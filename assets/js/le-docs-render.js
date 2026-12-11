/* JustEdit documents, part 2 of 3: LE.docsRender. 31 designs, one layout engine, two painters.
   A design is data (fonts, colours, header, table and totals styles). The layout engine flows a document onto A4 or
   US Letter pages as a display list (rectangles, lines, text runs, images) measured with the real font files
   (fontkit, the same metrics pdf-lib writes), so the SVG preview and the PDF match line for line.
   The PDF painter writes vector text in embedded, subsetted fonts; nothing is rasterised. Fonts come from
   LE.fonts (on-device library; Chinese and Japanese are an on-demand fetch, and labels fall back to English
   when they are not on this copy). Needs le-docs-core.js. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var D = LE.docs;
  if (!D || LE.docsRender) return;
  var d = global.document;

  function asset(path) {
    var root = '';
    try { root = d.documentElement.getAttribute('data-root') || ''; } catch (e) { root = ''; }
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    return root + path;
  }
  function lazy(path) { return LE.lazy ? Promise.resolve(LE.lazy(asset(path))) : Promise.reject(new Error('loader missing')); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* =====================================================================
     Designs. Colours: ink (text), muted, faint, accent, rule (hairlines), soft (tints), paper (page tint or null),
     band/bandInk/bandMuted (header band or sidebar). '@a' means "the accent" (the person's own colour if set).
     ===================================================================== */

  function F(display, dw, body, bw, strong, sw, label, lw) {
    return { display: [display, dw || 400], body: [body, bw || 400], bold: [strong || body, sw || 600], label: [label || strong || body, lw || sw || 600] };
  }
  var DESIGNS = [
    /* ---- luxury ---- */
    { id: 'aurum', name: 'Aurum', group: 'Luxury', fonts: F('Cormorant Garamond', 500, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#1C1915', muted: '#6E665B', faint: '#9A9184', accent: '#9A7A3C', rule: '#D9CFBC', soft: '#F3EDE2', paper: '#FBF8F2' },
      header: 'center', monogram: true, ornament: true, table: 'open', totals: 'double', frame: 'double', title: { size: 27, ls: 7, caps: true }, label: { caps: true, ls: 1.7, size: 6.6 }, body: 8.6, margin: 52 },
    { id: 'sovereign', name: 'Sovereign', group: 'Luxury', fonts: F('Bodoni Moda', 500, 'Lato', 400, 'Lato', 700, 'Lato', 700),
      c: { ink: '#14213A', muted: '#5A6478', faint: '#8B93A3', accent: '#A88A55', rule: '#D6D9E0', soft: '#F2F0EA', band: '#14213A', bandInk: '#F5EFE3', bandMuted: '#B9AE97' },
      header: 'band', bandH: 132, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 28, ls: 4, caps: true }, label: { caps: true, ls: 1.4, size: 6.6 }, body: 8.7 },
    { id: 'maison', name: 'Maison', group: 'Luxury', fonts: F('Bodoni Moda', 400, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#0E0E0E', muted: '#5C5C5C', faint: '#8F8F8F', accent: '#0E0E0E', rule: '#D4D4D4', soft: '#F4F4F2' },
      header: 'title', titleAlign: 'center', table: 'open', totals: 'stack', title: { size: 40, ls: 12, caps: true }, label: { caps: true, ls: 2.2, size: 6.4 }, body: 8.6, margin: 60, thinRules: true },
    { id: 'heritage', name: 'Heritage', group: 'Luxury', fonts: F('EB Garamond', 500, 'EB Garamond', 400, 'EB Garamond', 600, 'EB Garamond', 500),
      c: { ink: '#1E2B24', muted: '#5B6A61', faint: '#8D9A91', accent: '#1F4A36', rule: '#CFC6B0', soft: '#EFEBDF', paper: '#FAF7EF', gilt: '#A3864A' },
      header: 'letter', monogram: true, table: 'rule', totals: 'double', frame: 'single', title: { size: 30, ls: 2.5, caps: true }, label: { caps: true, ls: 1.3, size: 7 }, body: 9.6, margin: 56 },
    { id: 'atelier', name: 'Atelier', group: 'Luxury', fonts: F('Italiana', 400, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#2A2320', muted: '#6F625B', faint: '#9C8F87', accent: '#9C553B', rule: '#E0D3C6', soft: '#F1E8DE', paper: '#F8F3EC' },
      header: 'center', ornament: true, table: 'soft', totals: 'stack', title: { size: 34, ls: 6, caps: true }, label: { caps: true, ls: 1.8, size: 6.5 }, body: 8.6, margin: 56 },
    { id: 'noir', name: 'Noir', group: 'Luxury', fonts: F('Playfair Display', 500, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#121212', muted: '#5E5E5E', faint: '#8E8E8E', accent: '#B39462', rule: '#DEDAD2', soft: '#F4F1EB', band: '#121212', bandInk: '#F1EADD', bandMuted: '#A89C86' },
      header: 'band', bandH: 150, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 32, ls: 3, caps: false }, label: { caps: true, ls: 1.4, size: 6.4 }, body: 8.5 },
    { id: 'regent', name: 'Regent', group: 'Luxury', fonts: F('Cormorant Garamond', 600, 'Manrope', 400, 'Manrope', 600, 'Manrope', 600),
      c: { ink: '#2A1A1F', muted: '#6B5A60', faint: '#9A8B90', accent: '#7A2638', rule: '#E4D9DB', soft: '#F6EFF0', band: '#4A1625', bandInk: '#F7EDE6', bandMuted: '#CDA97A' },
      header: 'side', sideW: 176, table: 'rule', totals: 'double', title: { size: 36, ls: 1.5, caps: false }, label: { caps: true, ls: 1.5, size: 6.4 }, body: 8.5 },
    { id: 'ambassador', name: 'Ambassador', group: 'Luxury', fonts: F('Cinzel', 500, 'Montserrat', 400, 'Montserrat', 600, 'Montserrat', 600),
      c: { ink: '#1B2A4A', muted: '#5C677D', faint: '#8F98AA', accent: '#1B2A4A', rule: '#CDD3DE', soft: '#F0F2F6', gilt: '#8E96A8' },
      header: 'center', ornament: true, table: 'rule', totals: 'double', frame: 'corners', title: { size: 26, ls: 5, caps: true }, label: { caps: true, ls: 1.6, size: 6.2 }, body: 8.2, margin: 58 },
    { id: 'lumiere', name: 'Lumière', group: 'Luxury', fonts: F('Fraunces', 400, 'DM Sans', 400, 'DM Sans', 600, 'DM Sans', 600),
      c: { ink: '#231E18', muted: '#6C6357', faint: '#9B9184', accent: '#8C6A43', rule: '#E6DDCF', soft: '#F4EEE4', paper: '#FDFBF6' },
      header: 'title', table: 'zebra', totals: 'box', boxFill: 'soft', title: { size: 42, ls: -0.5, caps: false }, label: { caps: true, ls: 1.3, size: 6.6 }, body: 8.8, margin: 54 },
    { id: 'obsidian', name: 'Obsidian', group: 'Luxury', fonts: F('Marcellus', 400, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#1A1A1C', muted: '#5F5F66', faint: '#90909A', accent: '#9C8352', rule: '#E2E0DC', soft: '#F3F2EF', band: '#1C1C1E', bandInk: '#EFE9DD', bandMuted: '#BFA46F' },
      header: 'side', sideW: 184, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 30, ls: 4, caps: true }, label: { caps: true, ls: 1.5, size: 6.3 }, body: 8.4 },
    /* ---- classic ---- */
    { id: 'ledger', name: 'Ledger', group: 'Classic', fonts: F('Source Serif 4', 600, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#16202E', muted: '#566173', faint: '#8691A2', accent: '#1F3A5F', rule: '#B9C2CF', soft: '#EEF2F7' },
      header: 'letter', table: 'grid', totals: 'grid', title: { size: 24, ls: 0.5, caps: true }, label: { caps: false, ls: 0, size: 7.6 }, body: 8.8, margin: 40 },
    { id: 'charter', name: 'Charter', group: 'Classic', fonts: F('Lora', 600, 'Lato', 400, 'Lato', 700, 'Lato', 700),
      c: { ink: '#231A17', muted: '#62544F', faint: '#958883', accent: '#7A2E2E', rule: '#DDD3CD', soft: '#F5EFEC' },
      header: 'letter', doubleRule: true, table: 'soft', totals: 'stack', title: { size: 28, ls: 1, caps: false }, label: { caps: true, ls: 1.1, size: 6.8 }, body: 8.9 },
    { id: 'gazette', name: 'Gazette', group: 'Classic', fonts: F('Newsreader', 600, 'Newsreader', 400, 'Newsreader', 600, 'Newsreader', 600),
      c: { ink: '#141414', muted: '#545454', faint: '#8A8A8A', accent: '#141414', rule: '#CFCFCF', soft: '#F2F1EE' },
      header: 'title', newsRule: true, table: 'rule', totals: 'double', title: { size: 46, ls: -0.8, caps: false }, label: { caps: true, ls: 1, size: 7 }, body: 9.8 },
    /* ---- corporate ---- */
    { id: 'meridian', name: 'Meridian', group: 'Corporate', fonts: F('IBM Plex Sans', 600, 'IBM Plex Sans', 400, 'IBM Plex Sans', 600, 'IBM Plex Sans', 600),
      c: { ink: '#101828', muted: '#4D5869', faint: '#8390A2', accent: '#0F4C81', rule: '#D9DEE6', soft: '#EEF3F8', band: '#0F4C81', bandInk: '#FFFFFF', bandMuted: '#BFD3E8' },
      header: 'band', bandH: 112, table: 'fill', totals: 'box', boxFill: 'accent', title: { size: 26, ls: 0.5, caps: true }, label: { caps: true, ls: 0.9, size: 6.6 }, body: 8.6 },
    { id: 'northwind', name: 'Northwind', group: 'Corporate', fonts: F('Inter', 700, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#0F172A', muted: '#475569', faint: '#7C8798', accent: '#2F5D8A', rule: '#E2E8F0', soft: '#F1F5F9' },
      header: 'stripe', stripes: ['@a'], meta: 'strip', table: 'soft', totals: 'stack', title: { size: 24, ls: -0.3, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.5 },
    { id: 'summit', name: 'Summit', group: 'Corporate', fonts: F('Manrope', 700, 'Manrope', 400, 'Manrope', 600, 'Manrope', 600),
      c: { ink: '#0B2526', muted: '#4A6264', faint: '#7F9597', accent: '#0F5F63', rule: '#D7E3E3', soft: '#EDF4F4', band: '#0F5F63', bandInk: '#FFFFFF', bandMuted: '#B7D6D7' },
      header: 'split', table: 'rule', totals: 'box', boxFill: 'accent', title: { size: 30, ls: -0.4, caps: false }, label: { caps: true, ls: 0.9, size: 6.5 }, body: 8.5 },
    { id: 'pinnacle', name: 'Pinnacle', group: 'Corporate', fonts: F('Source Serif 4', 600, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#13233A', muted: '#4F5E73', faint: '#8593A6', accent: '#1D3D6B', rule: '#DAE0E8', soft: '#F0F3F7', band: '#13233A', bandInk: '#FFFFFF', bandMuted: '#B3C0D3' },
      header: 'letter', footBand: true, meta: 'strip', table: 'zebra', totals: 'stack', title: { size: 30, ls: 0, caps: false }, label: { caps: true, ls: 0.9, size: 6.8 }, body: 9 },
    { id: 'keystone', name: 'Keystone', group: 'Corporate', fonts: F('Public Sans', 700, 'Public Sans', 400, 'Public Sans', 600, 'Public Sans', 600),
      c: { ink: '#1E293B', muted: '#4B5869', faint: '#7F8A9B', accent: '#334155', rule: '#E2E8F0', soft: '#F1F5F9', band: '#334155', bandInk: '#FFFFFF', bandMuted: '#CBD5E1' },
      header: 'block', table: 'rule', totals: 'stack', title: { size: 22, ls: 0.8, caps: true }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.5, radius: 6 },
    /* ---- minimal ---- */
    { id: 'swiss', name: 'Swiss', group: 'Minimal', fonts: F('Inter Tight', 700, 'Inter Tight', 400, 'Inter Tight', 600, 'Inter Tight', 600),
      c: { ink: '#0A0A0A', muted: '#555555', faint: '#8A8A8A', accent: '#E2261C', rule: '#DADADA', soft: '#F3F3F3' },
      header: 'title', dot: true, meta: 'strip', table: 'rule', totals: 'stack', title: { size: 44, ls: -1.5, caps: false }, label: { caps: false, ls: 0, size: 7.4, color: 'faint' }, body: 8.8 },
    { id: 'paper', name: 'Paper', group: 'Minimal', fonts: F('DM Sans', 600, 'DM Sans', 400, 'DM Sans', 600, 'DM Sans', 500),
      c: { ink: '#1F1F1F', muted: '#626262', faint: '#959595', accent: '#1F1F1F', rule: '#E4E4E4', soft: '#F5F5F5' },
      header: 'letter', noRule: true, table: 'open', totals: 'stack', title: { size: 22, ls: 0, caps: false }, label: { caps: false, ls: 0, size: 7.4, color: 'faint' }, body: 8.8, margin: 56 },
    { id: 'mono', name: 'Mono', group: 'Minimal', fonts: F('IBM Plex Sans', 600, 'IBM Plex Mono', 400, 'IBM Plex Mono', 700, 'IBM Plex Mono', 400),
      c: { ink: '#111111', muted: '#565656', faint: '#8C8C8C', accent: '#111111', rule: '#D6D6D6', soft: '#F2F2F2' },
      header: 'letter', table: 'rule', totals: 'stack', title: { size: 20, ls: 2, caps: true }, label: { caps: true, ls: 0.6, size: 6.6 }, body: 8 },
    { id: 'air', name: 'Air', group: 'Minimal', fonts: F('Outfit', 500, 'Outfit', 400, 'Outfit', 600, 'Outfit', 500),
      c: { ink: '#16161D', muted: '#5D5D6B', faint: '#9090A0', accent: '#4F46E5', rule: '#E7E7EF', soft: '#F4F4FB' },
      header: 'title', meta: 'strip', table: 'open', totals: 'stack', accentTotal: true, title: { size: 40, ls: -0.8, caps: false }, label: { caps: false, ls: 0, size: 7.4, color: 'faint' }, body: 9, margin: 56 },
    /* ---- modern ---- */
    { id: 'studio', name: 'Studio', group: 'Modern', fonts: F('Space Grotesk', 700, 'Space Grotesk', 400, 'Space Grotesk', 600, 'Space Grotesk', 600),
      c: { ink: '#15121F', muted: '#56506A', faint: '#8A859C', accent: '#5B3FD9', rule: '#E6E2F3', soft: '#F3F0FD', band: '#5B3FD9', bandInk: '#FFFFFF', bandMuted: '#D9D0FF' },
      header: 'block', table: 'soft', totals: 'box', boxFill: 'accent', title: { size: 24, ls: -0.3, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.6, radius: 10 },
    { id: 'horizon', name: 'Horizon', group: 'Modern', fonts: F('Plus Jakarta Sans', 700, 'Plus Jakarta Sans', 400, 'Plus Jakarta Sans', 600, 'Plus Jakarta Sans', 600),
      c: { ink: '#1D1512', muted: '#5F5550', faint: '#958A85', accent: '#C9482A', rule: '#EEE4E0', soft: '#FBF1EE', band: '#C9482A', bandInk: '#FFFFFF', bandMuted: '#FFD9CF' },
      header: 'card', table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 26, ls: -0.3, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.6, radius: 12 },
    { id: 'slate', name: 'Slate', group: 'Modern', fonts: F('Figtree', 700, 'Figtree', 400, 'Figtree', 600, 'Figtree', 600),
      c: { ink: '#111827', muted: '#4B5563', faint: '#7F8896', accent: '#047857', rule: '#E5E7EB', soft: '#F0FAF5', band: '#1E293B', bandInk: '#FFFFFF', bandMuted: '#9FB3C8' },
      header: 'band', bandH: 118, table: 'rule', totals: 'box', boxFill: 'accent', title: { size: 28, ls: -0.3, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.6 },
    /* ---- bold ---- */
    { id: 'bold', name: 'Bold', group: 'Bold', fonts: F('Archivo Black', 400, 'Archivo', 400, 'Archivo', 700, 'Archivo', 700),
      c: { ink: '#0B0B0B', muted: '#4F4F4F', faint: '#858585', accent: '#F2C230', accentInk: '#0B0B0B', rule: '#DCDCDC', soft: '#F5F5F5', head: '#0B0B0B', headInk: '#FFFFFF' },
      header: 'title', table: 'fill', totals: 'band', title: { size: 50, ls: -1.5, caps: true }, label: { caps: true, ls: 0.6, size: 6.6 }, body: 8.6 },
    { id: 'signal', name: 'Signal', group: 'Bold', fonts: F('Oswald', 600, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#141414', muted: '#525252', faint: '#888888', accent: '#C81E3A', rule: '#E3E3E3', soft: '#FBEFF1', band: '#C81E3A', bandInk: '#FFFFFF', bandMuted: '#FFD3DA' },
      header: 'split', table: 'fill', totals: 'box', boxFill: 'accent', title: { size: 40, ls: 1, caps: true }, label: { caps: true, ls: 0.9, size: 6.5 }, body: 8.5 },
    { id: 'poster', name: 'Poster', group: 'Bold', fonts: F('Bricolage Grotesque', 800, 'Bricolage Grotesque', 400, 'Bricolage Grotesque', 600, 'Bricolage Grotesque', 600),
      c: { ink: '#10213F', muted: '#4C5A73', faint: '#8390A6', accent: '#1E40AF', rule: '#E1E6F0', soft: '#EEF2FB', band: '#1E40AF', bandInk: '#FFFFFF', bandMuted: '#C7D4F5' },
      header: 'title', bigNumber: true, table: 'rule', totals: 'band', title: { size: 54, ls: -2, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.8 },
    /* ---- creative ---- */
    { id: 'canvas', name: 'Canvas', group: 'Creative', fonts: F('Fraunces', 600, 'Karla', 400, 'Karla', 700, 'Karla', 700),
      c: { ink: '#1F2A24', muted: '#56645B', faint: '#8A968E', accent: '#557A63', rule: '#DFE5DF', soft: '#EEF3EE', paper: '#F9F7F2', blob: '#E3ECE4', blob2: '#F1E3CF' },
      header: 'letter', circles: true, noRule: true, table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 34, ls: -0.6, caps: false }, label: { caps: true, ls: 1, size: 6.6 }, body: 9, radius: 10 },
    { id: 'prism', name: 'Prism', group: 'Creative', fonts: F('Sora', 600, 'Sora', 400, 'Sora', 600, 'Sora', 600),
      c: { ink: '#14171F', muted: '#535A68', faint: '#888F9C', accent: '#0E7C86', rule: '#E4E7EC', soft: '#EEF6F7' },
      header: 'stripe', stripes: ['#0E7C86', '#E3A13B', '#C8553D'], table: 'soft', totals: 'stack', accentTotal: true, title: { size: 26, ls: -0.4, caps: false }, label: { caps: true, ls: 0.9, size: 6.3 }, body: 8.2 },
    { id: 'botanica', name: 'Botanica', group: 'Creative', fonts: F('Lora', 500, 'Work Sans', 400, 'Work Sans', 600, 'Work Sans', 500),
      c: { ink: '#25281C', muted: '#5F6452', faint: '#929682', accent: '#5B6B2E', rule: '#E2E3D6', soft: '#F2F3E8', paper: '#FBFAF5', blob: '#E8EAD8', blob2: '#F3E9D6' },
      header: 'center', arcs: true, table: 'open', totals: 'double', title: { size: 32, ls: 2, caps: false }, label: { caps: true, ls: 1.4, size: 6.4 }, body: 8.7, margin: 54 },
    /* ---- seasonal (winter holidays). Decoration only in the top and bottom strips and the margins, drawn as light
       vector motifs that fade to pale grey in black and white; tables, totals and legal text are the plain archetypes. ---- */
    { id: 'evergreen', name: 'Evergreen Gilt', group: 'Seasonal', tone: 'Luxury', fonts: F('Cormorant Garamond', 600, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#16241B', muted: '#56645A', faint: '#8C978F', accent: '#1E4D33', rule: '#D9D2BF', soft: '#F1EEE3', band: '#173A27', bandInk: '#F6EEDB', bandMuted: '#C9A962', deco: '#C9A962', deco2: '#7FA287' },
      header: 'band', bandH: 140, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 30, ls: 4, caps: true }, label: { caps: true, ls: 1.5, size: 6.5 }, body: 8.6,
      season: { motifs: ['holly-band', 'lineart-foot'] } },
    { id: 'mulled', name: 'Mulled Champagne', group: 'Seasonal', tone: 'Luxury', fonts: F('Playfair Display', 500, 'Lato', 400, 'Lato', 700, 'Lato', 700),
      c: { ink: '#2B1A1E', muted: '#6A5A5C', faint: '#9A8C8D', accent: '#6E1F2F', rule: '#E6D9CF', soft: '#F5EDE3', paper: '#FBF7F0', deco: '#C8A97E', deco2: '#B9828C' },
      header: 'center', ornament: true, table: 'open', totals: 'double', frame: 'single', title: { size: 28, ls: 6, caps: true }, label: { caps: true, ls: 1.6, size: 6.4 }, body: 8.5, margin: 54,
      season: { motifs: ['baubles', 'stars-foot'] } },
    { id: 'midnight', name: 'Midnight Silver', group: 'Seasonal', tone: 'Luxury', fonts: F('Bodoni Moda', 500, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#141A2A', muted: '#586074', faint: '#8B92A3', accent: '#26324F', rule: '#D9DDE5', soft: '#EFF1F5', band: '#121A2C', bandInk: '#EEF1F6', bandMuted: '#A9B2C3', deco: '#B8C1D1', deco2: '#7E8BA3' },
      header: 'band', bandH: 140, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 30, ls: 5, caps: true }, label: { caps: true, ls: 1.4, size: 6.4 }, body: 8.5,
      season: { motifs: ['snow-band', 'snow-foot'] } },
    { id: 'gilded', name: 'Gilded Ivory', group: 'Seasonal', tone: 'Luxury', fonts: F('Cormorant Garamond', 500, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#1E1A14', muted: '#6C6458', faint: '#9A9183', accent: '#9C7B3C', rule: '#E2D7C1', soft: '#F4EEE2', paper: '#FCF9F2', deco: '#C9AE74', deco2: '#C9AE74' },
      header: 'center', monogram: true, ornament: true, table: 'open', totals: 'double', frame: 'double', title: { size: 27, ls: 7, caps: true }, label: { caps: true, ls: 1.7, size: 6.5 }, body: 8.6, margin: 54,
      season: { motifs: ['lineart-corners'] } },
    { id: 'firstsnow', name: 'First Snow', group: 'Seasonal', tone: 'Luxury', fonts: F('Fraunces', 400, 'DM Sans', 400, 'DM Sans', 600, 'DM Sans', 600),
      c: { ink: '#1B2530', muted: '#5E6976', faint: '#919BA7', accent: '#4B6982', rule: '#E3E8EE', soft: '#F2F5F8', deco: '#C3D1DE', deco2: '#DCE5EE' },
      header: 'title', meta: 'strip', table: 'open', totals: 'stack', accentTotal: true, title: { size: 40, ls: -0.6, caps: false }, label: { caps: true, ls: 1.2, size: 6.4 }, body: 8.8, margin: 54,
      season: { motifs: ['snow-top', 'snow-foot'] } },
    { id: 'yuletide', name: 'Yuletide', group: 'Seasonal', tone: 'Classic', fonts: F('Libre Baskerville', 700, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#1E1A1A', muted: '#5E5656', faint: '#928A8A', accent: '#9E2A2F', rule: '#E2D8D2', soft: '#F6EFEA', deco: '#C9656A', deco2: '#5E8C6E' },
      header: 'letter', doubleRule: true, table: 'soft', totals: 'stack', title: { size: 24, ls: 1, caps: true }, label: { caps: true, ls: 1, size: 6.6 }, body: 8.8,
      season: { motifs: ['garland-top'] } },
    { id: 'hearth', name: 'Hearth', group: 'Seasonal', tone: 'Classic', fonts: F('Lora', 600, 'Lato', 400, 'Lato', 700, 'Lato', 700),
      c: { ink: '#231917', muted: '#62534F', faint: '#958783', accent: '#A3302B', rule: '#E6DAD3', soft: '#F7EFEA', deco: '#C0423C', deco2: '#86AE93' },
      header: 'stripe', stripes: ['#A3302B', '#2F6B4A', '#C9A24A'], table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 28, ls: 0, caps: false }, label: { caps: true, ls: 1, size: 6.5 }, body: 8.7,
      season: { motifs: ['holly-foot'] } },
    { id: 'carol', name: 'Carol', group: 'Seasonal', tone: 'Classic', fonts: F('EB Garamond', 500, 'EB Garamond', 400, 'EB Garamond', 600, 'EB Garamond', 500),
      c: { ink: '#16203A', muted: '#57607A', faint: '#8B93A8', accent: '#1F2E57', rule: '#D9DDE6', soft: '#EEF0F6', deco: '#C3A35E', deco2: '#9FA9C6' },
      header: 'center', ornament: true, table: 'rule', totals: 'double', title: { size: 30, ls: 3, caps: true }, label: { caps: true, ls: 1.3, size: 7 }, body: 9.6, margin: 54,
      season: { motifs: ['stars-top', 'stars-foot'] } },
    { id: 'nutcracker', name: 'Nutcracker', group: 'Seasonal', tone: 'Classic', fonts: F('Playfair Display', 600, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#1F1717', muted: '#5F5555', faint: '#938989', accent: '#A11F2C', rule: '#E5DADA', soft: '#F8EFEF', deco: '#DB7A83', deco2: '#D7B565' },
      header: 'letter', table: 'rule', totals: 'stack', title: { size: 28, ls: 0.5, caps: false }, label: { caps: true, ls: 1, size: 6.5 }, body: 8.7, margin: 56,
      season: { motifs: ['ribbon-left'] } },
    { id: 'pinewood', name: 'Pinewood', group: 'Seasonal', tone: 'Classic', fonts: F('Source Serif 4', 600, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#17221B', muted: '#536059', faint: '#87938C', accent: '#245A3B', rule: '#D9E2DC', soft: '#EEF4F0', deco: '#8DB09A', deco2: '#B9CFC0' },
      header: 'letter', table: 'grid', totals: 'grid', title: { size: 24, ls: 0.5, caps: true }, label: { caps: false, ls: 0, size: 7.6 }, body: 8.8, margin: 44,
      season: { motifs: ['pines-foot'] } },
    { id: 'frost', name: 'Frost', group: 'Seasonal', tone: 'Modern', fonts: F('Manrope', 700, 'Manrope', 400, 'Manrope', 600, 'Manrope', 600),
      c: { ink: '#0F2230', muted: '#4B6070', faint: '#8094A3', accent: '#21607F', rule: '#DCE7EE', soft: '#EEF5F9', band: '#21607F', bandInk: '#FFFFFF', bandMuted: '#BFDDEB', deco: '#BBD5E3', deco2: '#DDEBF2' },
      header: 'block', table: 'soft', totals: 'box', boxFill: 'accent', title: { size: 22, ls: 0, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.6, radius: 10,
      season: { motifs: ['snow-top', 'snow-foot'] } },
    { id: 'peppermint', name: 'Peppermint', group: 'Seasonal', tone: 'Modern', fonts: F('Plus Jakarta Sans', 700, 'Plus Jakarta Sans', 400, 'Plus Jakarta Sans', 600, 'Plus Jakarta Sans', 600),
      c: { ink: '#1E1416', muted: '#5F5254', faint: '#958889', accent: '#C2303B', rule: '#EFE2E3', soft: '#FCF1F2', band: '#B92B36', bandInk: '#FFFFFF', bandMuted: '#FFD5D9', deco: '#E9A1A7', deco2: '#F4C6CA' },
      header: 'card', table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 26, ls: -0.3, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.6, radius: 12,
      season: { motifs: ['candy-foot'] } },
    { id: 'tinsel', name: 'Tinsel', group: 'Seasonal', tone: 'Modern', fonts: F('Space Grotesk', 700, 'Space Grotesk', 400, 'Space Grotesk', 600, 'Space Grotesk', 600),
      c: { ink: '#16130E', muted: '#5A544A', faint: '#8F887C', accent: '#9A6B16', rule: '#ECE5D8', soft: '#F8F3E8', deco: '#D9B25C', deco2: '#E7CF9A' },
      header: 'title', dot: true, meta: 'strip', table: 'rule', totals: 'stack', accentTotal: true, title: { size: 42, ls: -1.4, caps: false }, label: { caps: false, ls: 0, size: 7.4, color: 'faint' }, body: 8.8,
      season: { motifs: ['confetti-top', 'confetti-foot'] } },
    { id: 'gingerbread', name: 'Gingerbread', group: 'Seasonal', tone: 'Modern', fonts: F('Fraunces', 600, 'Karla', 400, 'Karla', 700, 'Karla', 700),
      c: { ink: '#2A1C14', muted: '#68584D', faint: '#9C8C80', accent: '#8A4F2A', rule: '#EADFD5', soft: '#F8F0E8', paper: '#FDF9F4', band: '#8A4F2A', bandInk: '#FFFFFF', bandMuted: '#F2D9C4', deco: '#D8A984', deco2: '#E9CDB4' },
      header: 'card', table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 28, ls: -0.4, caps: false }, label: { caps: true, ls: 0.9, size: 6.6 }, body: 8.9, radius: 14,
      season: { motifs: ['dots-foot'] } },
    { id: 'aurora', name: 'Aurora', group: 'Seasonal', tone: 'Modern', fonts: F('Sora', 600, 'Sora', 400, 'Sora', 600, 'Sora', 600),
      c: { ink: '#121726', muted: '#535B6F', faint: '#888FA2', accent: '#3B5B8F', rule: '#E2E6EE', soft: '#EFF3F9', deco: '#9FC3D6', deco2: '#B7A9DB' },
      header: 'stripe', stripes: ['#2F7C8C', '#3B5B8F', '#6E5BA8'], table: 'soft', totals: 'stack', accentTotal: true, title: { size: 26, ls: -0.4, caps: false }, label: { caps: true, ls: 0.9, size: 6.3 }, body: 8.3,
      season: { motifs: ['snow-foot'] } }
  ];
  var BY_ID = {};
  DESIGNS.forEach(function (x) { BY_ID[x.id] = x; });
  var GROUPS = ['Seasonal', 'Luxury', 'Corporate', 'Minimal', 'Creative', 'Bold', 'Classic', 'Modern'];
  /* The winter holiday season by the device date: 15 November to 7 January. */
  function seasonOn(iso) {
    var dt = iso ? new Date(iso + 'T12:00:00') : new Date();
    if (isNaN(dt.getTime())) return false;
    var m = dt.getMonth() + 1, day = dt.getDate();
    return (m === 11 && day >= 15) || m === 12 || (m === 1 && day <= 7);
  }

  var PAGES = { A4: [595.28, 841.89], Letter: [612, 792] };

  /* =====================================================================
     Fonts: fontkit faces from LE.fonts.bytes, with fallbacks for glyphs a face lacks
     ===================================================================== */

  var CJK_FAMILY = { zh: 'Noto Sans SC', ja: 'Noto Sans JP' };
  var faceCache = {};          /* family|weight|subsets → face */
  var fkOf = typeof WeakMap === 'function' ? new WeakMap() : null;
  var stdFaces = null;

  function wantsCjk(text) { return /[　-ヿ㐀-鿿豈-﫿＀-￯]/.test(text); }
  function loadFace(family, weight, text) {
    if (!LE.fonts || typeof LE.fonts.bytes !== 'function') return Promise.reject(new Error('fonts unavailable'));
    return Promise.resolve(LE.fonts.bytes(family, weight, false, text)).then(function (bytes) {
      var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      var fk = fkOf && fkOf.get(bytes);
      if (!fk) { fk = global.fontkit.create(u8); if (fkOf) fkOf.set(bytes, fk); }
      var key = family + '|' + weight + '|' + u8.length;
      if (!faceCache[key]) faceCache[key] = { family: family, weight: weight, bytes: u8, fk: fk, upm: fk.unitsPerEm, widths: new Map(), key: key };
      return faceCache[key];
    });
  }
  /* Standard PDF fonts as a last resort (no font files): measured with pdf-lib's own metrics. */
  function standard() {
    if (stdFaces) return stdFaces;
    stdFaces = lazy('assets/vendor/pdf-lib.min.js').then(function () {
      var L = global.PDFLib;
      return L.PDFDocument.create().then(function (pdf) {
        return Promise.all([pdf.embedFont(L.StandardFonts.Helvetica), pdf.embedFont(L.StandardFonts.HelveticaBold)]).then(function (f) {
          return [400, 700].map(function (w, i) { return { family: 'Helvetica', css: 'Helvetica, Arial, sans-serif', weight: w, std: i ? 'HelveticaBold' : 'Helvetica', font: f[i], widths: new Map(), key: 'std' + w }; });
        });
      });
    });
    stdFaces.catch(function () { stdFaces = null; });
    return stdFaces;
  }

  /* Resolve the fonts a document needs: { roles: { display, body, bold, label: [faces…] }, cjk: 'ok'|'missing'|null } */
  function prepareFonts(design, doc, text) {
    var lang = (D.COUNTRIES[doc.country] || {}).lang;
    var needCjk = wantsCjk(text);
    var cjkFam = CJK_FAMILY[lang] || (needCjk ? (/[぀-ヿ]/.test(text) ? 'Noto Sans JP' : 'Noto Sans SC') : null);
    var roles = design.fonts;
    var jobs = {};
    function get(fam, w) { var k = fam + '|' + w; if (!jobs[k]) jobs[k] = loadFace(fam, w, text).catch(function () { return null; }); return jobs[k]; }
    var keys = Object.keys(roles);
    var ready = (LE.fonts && LE.fonts.bytes ? Promise.resolve() : Promise.reject(new Error('no fonts')));
    return ready.then(function () {
      return Promise.all(keys.map(function (r) {
        var fam = roles[r][0], w = roles[r][1];
        var fbW = w >= 600 ? 700 : 400;
        var list = [get(fam, w), get('Noto Sans', fbW)];
        if (needCjk && cjkFam) list.push(get(cjkFam, fbW));
        return Promise.all(list);
      }));
    }).then(function (sets) {
      var out = { roles: {}, cjk: null };
      keys.forEach(function (r, i) { out.roles[r] = sets[i].filter(Boolean); });
      if (needCjk) out.cjk = sets.some(function (s) { return s[2]; }) ? 'ok' : 'missing';
      var empty = keys.some(function (r) { return !out.roles[r].length; });
      if (!empty) return out;
      return standard().then(function (std) {
        keys.forEach(function (r) { if (!out.roles[r].length) out.roles[r] = [std[roles[r][1] >= 600 ? 1 : 0]]; });
        out.std = true;
        return out;
      });
    }, function () {
      return standard().then(function (std) {
        var out = { roles: {}, cjk: needCjk ? 'missing' : null, std: true };
        keys.forEach(function (r) { out.roles[r] = [std[roles[r][1] >= 600 ? 1 : 0]]; });
        return out;
      });
    });
  }

  function covers(face, cp) {
    if (face.std) return cp >= 0x20 && cp < 0x17F && cp !== 0x20B9;
    try { return face.fk.hasGlyphForCodePoint(cp); } catch (e) { return false; }
  }
  function rawWidth(face, s) {
    var w = face.widths.get(s);
    if (w != null) return w;
    if (face.std) { try { w = face.font.widthOfTextAtSize(s, 1000) / 1000; } catch (e) { w = s.length * 0.55; } }
    else {
      try { var run = face.fk.layout(s); w = 0; for (var i = 0; i < run.glyphs.length; i++) w += run.glyphs[i].advanceWidth; w /= face.upm; }
      catch (e) { w = s.length * 0.55; }
    }
    if (face.widths.size > 20000) face.widths.clear();
    face.widths.set(s, w);
    return w;
  }
  /* split text into runs per face of the chain (first face that has the glyph) */
  function runs(chain, s) {
    var out = [], cur = null, buf = '';
    var arr = Array.from(String(s));
    for (var i = 0; i < arr.length; i++) {
      var ch = arr[i], cp = ch.codePointAt(0), f = null;
      if (cp === 0x20 || cp === 0xA0) f = cur || chain[0];
      else { for (var k = 0; k < chain.length; k++) if (covers(chain[k], cp)) { f = chain[k]; break; } }
      if (!f) { f = chain[0]; ch = chain[0].std ? '?' : ch; }
      if (f.std && cp === 0xA0) ch = ' ';
      if (f !== cur) { if (buf) out.push({ s: buf, f: cur }); cur = f; buf = ch; } else buf += ch;
    }
    if (buf) out.push({ s: buf, f: cur });
    return out;
  }

  /* =====================================================================
     Colour helpers
     ===================================================================== */

  function hex(c) { var m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); return m ? '#' + m[1].toUpperCase() : null; }
  function rgb(c) { c = hex(c) || '#000000'; return [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255]; }
  function lum(c) { var v = rgb(c).map(function (x) { return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return '#' + x.map(function (v, i) { var n = Math.round((v * (1 - t) + y[i] * t) * 255); return ('0' + n.toString(16)).slice(-2); }).join('').toUpperCase(); }
  function inkOn(bg) { return contrast(bg, '#FFFFFF') >= contrast(bg, '#111111') ? '#FFFFFF' : '#111111'; }

  function palette(design, doc) {
    var c = Object.assign({}, design.c);
    var acc = hex(doc.accent) || c.accent;
    var custom = !!hex(doc.accent);
    var res = {};
    Object.keys(c).forEach(function (k) { res[k] = c[k] === '@a' ? acc : c[k]; });
    res.accent = acc;
    if (custom) {
      /* the person's colour drives the band too, when the design's band was its accent */
      if (design.c.band && design.c.band.toUpperCase() === design.c.accent.toUpperCase()) { res.band = acc; res.bandInk = inkOn(acc); res.bandMuted = mix(acc, res.bandInk, 0.7); }
      res.soft = mix(acc, '#FFFFFF', 0.92);
    }
    res.accentInk = c.accentInk && !custom ? c.accentInk : inkOn(acc);
    /* accent as text must stay readable on the page */
    var page = res.paper || '#FFFFFF';
    res.accentText = contrast(acc, page) >= 3 ? acc : res.ink;
    if (doc.printSafe) res.paper = null;
    return res;
  }

  /* =====================================================================
     Layout context
     ===================================================================== */

  function Ctx(doc, design, fonts, opts) {
    this.doc = doc; this.D = design; this.fonts = fonts; this.opts = opts || {};
    this.C = D.COUNTRIES[doc.country] || D.COUNTRIES.US;
    this.lang = this.C.lang || null;
    this.labels = doc.labels || 'en';
    if (fonts.cjk === 'missing' && (this.lang === 'zh' || this.lang === 'ja')) this.labels = 'en';
    this.col = palette(design, doc);
    var pg = PAGES[doc.paper] || PAGES.A4;
    this.W = pg[0]; this.H = pg[1];
    var m = design.margin || 48;
    this.M = { l: m, r: m, t: Math.min(m, 52), b: 54 };
    this.side = design.header === 'side' ? (design.sideW || 176) : 0;
    this.x0 = this.side ? this.side + 32 : this.M.l;
    this.x1 = this.W - this.M.r;
    this.pages = [];
    this.page = null;
    this.y = 0;
    this.bs = design.body || 8.6;
    this.warnings = [];
    this.title = doc.kind === 'letter' ? { a: '', b: null } : D.title(doc.kind, doc.country, this.labels);
  }
  var P = Ctx.prototype;
  P.chain = function (role) { return this.fonts.roles[role] || this.fonts.roles.body; };
  P.L = function (key) { return D.label(key, { lang: this.lang, labels: this.labels }); };
  P.Ls = function (key, sep) { var l = this.L(key); return l.b ? l.a + (sep || ' / ') + l.b : l.a; };
  P.money = function (v, o) { return D.money(v, this.doc, o); };
  P.date = function (iso) { return D.formatDate(iso, this.doc.country, this.doc.dateStyle === 'long' ? 'long' : 'num'); };
  P.width = function (s, o) {
    o = o || {};
    var size = o.size || this.bs, ls = o.ls || 0;
    s = o.caps ? String(s).toUpperCase() : String(s);
    var w = 0, n = 0;
    runs(this.chain(o.f || 'body'), s).forEach(function (r) { w += rawWidth(r.f, r.s) * size; n += Array.from(r.s).length; });
    return w + ls * Math.max(0, n - 1);
  };
  P.newPage = function () {
    this.page = { w: this.W, h: this.H, ops: [] };
    this.pages.push(this.page);
    this.decor(this.pages.length === 1);
    this.y = this.M.t;
    if (this.pages.length > 1) this.contHeader();
    return this.page;
  };
  P.bottom = function () { return this.H - this.M.b - (this.D.footBand ? 26 : 0); };
  P.ensure = function (h) { if (this.y + h > this.bottom()) { this.newPage(); return true; } return false; };
  P.op = function (o) { if (this._deco) { o.deco = true; if (!o.box) o.box = opBox(o); } this.page.ops.push(o); return o; };
  /* a line icon (Lucide paths, le-docs-designs.js) in a size × size box with its top-left at x, y; vector stroke */
  P.icon = function (name, x, y, size, color) {
    var X = LE.docsDesigns;
    var d = X && X.iconPath ? X.iconPath(name, x, y, size) : '';
    if (!d) return 0;
    this.op({ t: 'path', d: d, fill: null, stroke: color || this.col.accentText, sw: n2(Math.max(0.45, size / 24 * 1.75)), icon: name, box: [x, y, x + size, y + size] });
    return size;
  };
  /* bounding box of a decoration op (tests check that decoration stays in the strips and margins) */
  function opBox(o) {
    if (o.t === 'line') return [Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2)];
    if (o.t === 'circle') return [o.cx - o.r, o.cy - o.r, o.cx + o.r, o.cy + o.r];
    if (o.t === 'rect') return [o.x, o.y, o.x + o.w, o.y + o.h];
    if (o.t === 'path') { var n = String(o.d).match(/-?\d+(\.\d+)?/g).map(Number), xs = [], ys = []; for (var i = 0; i + 1 < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); } return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)]; }
    return null;
  }
  P.rect = function (x, y, w, h, o) { o = o || {}; return this.op({ t: 'rect', x: x, y: y, w: w, h: h, fill: o.fill || null, stroke: o.stroke || null, sw: o.sw || 0.6, r: o.r || 0 }); };
  P.hline = function (x1, x2, y, color, w, dash) { return this.op({ t: 'line', x1: x1, y1: y, x2: x2, y2: y, color: color || this.col.rule, w: w || 0.5, dash: dash || null }); };
  P.vline = function (x, y1, y2, color, w) { return this.op({ t: 'line', x1: x, y1: y1, x2: x, y2: y2, color: color || this.col.rule, w: w || 0.5 }); };
  P.circle = function (cx, cy, r, o) { o = o || {}; return this.op({ t: 'circle', cx: cx, cy: cy, r: r, fill: o.fill || null, stroke: o.stroke || null, sw: o.sw || 0.6 }); };
  /* text at baseline y. o: f (role), size, color, ls, caps, align ('left'|'right'|'center'), w (box width for align) */
  P.text = function (x, y, s, o) {
    o = o || {};
    s = String(s == null ? '' : s);
    if (o.caps) s = s.toUpperCase();
    if (!s) return 0;
    var size = o.size || this.bs, ls = o.ls || 0;
    var rs = runs(this.chain(o.f || 'body'), s);
    var w = 0, n = 0;
    rs.forEach(function (r) { r.w = rawWidth(r.f, r.s) * size; w += r.w; n += Array.from(r.s).length; });
    var total = w + ls * Math.max(0, n - 1);
    var sx = x;
    if (o.align === 'right') sx = x - total;
    else if (o.align === 'center') sx = x - total / 2;
    var cx = sx, self = this;
    /* rotated text (stamps, watermarks): o.rot degrees clockwise about the pivot (o.px, o.py; default the anchor) */
    var rot = o.rot || 0, px = o.px != null ? o.px : x, py = o.py != null ? o.py : y;
    var ca = Math.cos(rot * Math.PI / 180), sa = Math.sin(rot * Math.PI / 180);
    rs.forEach(function (r) {
      var cnt = Array.from(r.s).length;
      var op = { t: 'text', x: cx, y: y, s: r.s, face: r.f, size: size, color: o.color || self.col.ink, ls: ls };
      if (rot) { var dx = cx - px, dy = y - py; op.x = px + dx * ca - dy * sa; op.y = py + dx * sa + dy * ca; op.rot = rot; }
      if (o.alpha != null && o.alpha < 1) op.alpha = o.alpha;
      if (o.wm) op.wm = true;
      self.op(op);
      cx += r.w + ls * cnt;
    });
    return total;
  };
  /* wrap text into lines that fit maxW (words, then characters for long words and CJK) */
  P.wrap = function (s, o, maxW) {
    var self = this, out = [];
    String(s == null ? '' : s).split(/\r?\n/).forEach(function (para) {
      if (!para.trim()) { out.push(''); return; }
      var tokens = para.match(/[　-ヿ㐀-鿿豈-﫿＀-￯]|[^\s　-ヿ㐀-鿿豈-﫿＀-￯]+\s*|\s+/g) || [];
      var line = '';
      tokens.forEach(function (tok) {
        var test = line + tok;
        if (!line || self.width(test.replace(/\s+$/, ''), o) <= maxW) { line = test; }
        else { out.push(line.replace(/\s+$/, '')); line = tok.replace(/^\s+/, ''); }
        while (line && self.width(line.replace(/\s+$/, ''), o) > maxW && Array.from(line).length > 1) {
          var arr = Array.from(line), cut = arr.length - 1;
          while (cut > 1 && self.width(arr.slice(0, cut).join(''), o) > maxW) cut--;
          out.push(arr.slice(0, cut).join('')); line = arr.slice(cut).join('');
        }
      });
      out.push(line.replace(/\s+$/, ''));
    });
    return out;
  };
  /* paragraph: returns the height used; lh is the line height factor */
  P.para = function (x, y, s, o, maxW, lh) {
    o = o || {};
    var size = o.size || this.bs, step = size * (lh || 1.42), self = this;
    var lines = this.wrap(s, o, maxW);
    lines.forEach(function (l, i) { if (l) self.text(o.align === 'right' ? x + maxW : o.align === 'center' ? x + maxW / 2 : x, y + size * 0.8 + i * step, l, o); });
    return lines.length * step;
  };
  P.paraHeight = function (s, o, maxW, lh) { var size = (o && o.size) || this.bs; return this.wrap(s, o, maxW).length * size * (lh || 1.42); };
  P.image = function (src, x, y, w, h) { if (src) this.op({ t: 'img', src: src, x: x, y: y, w: w, h: h }); };
  /* a small label in the design's label style */
  P.lab = function (x, y, key, o) {
    o = o || {};
    var L = this.D.label || {}, l = typeof key === 'string' ? this.L(key) : key;
    var st = { f: 'label', size: o.size || L.size || 6.6, ls: L.ls || 0, caps: L.caps, color: o.color || this.col[L.color || 'accentText'] || this.col.accentText, align: o.align };
    if (L.color === 'faint') st.color = o.color || this.col.faint;
    /* designs with an icon set put a small line icon before section labels */
    var icn = this.D.icons && o.icon !== false ? (o.icon || (typeof key === 'string' ? LAB_ICON[key] : null)) : null;
    if (icn && LE.docsDesigns && o.align !== 'center') {
      var isz = Math.max(7.5, st.size * 1.5);
      if (o.align === 'right') { var tw0 = this.width(l.a, st); this.icon(icn, x - tw0 - isz - 3.5, y - isz * 0.8, isz, o.iconColor || this.col.iconC || st.color); }
      else { this.icon(icn, x, y - isz * 0.8, isz, o.iconColor || this.col.iconC || st.color); x += isz + 3.5; }
    }
    var w = this.text(x, y, l.a, st);
    if (l.b && !o.single) {
      var st2 = Object.assign({}, st, { f: 'body', caps: false, ls: 0, color: o.color2 || this.col.faint, size: st.size * 0.98 });
      if (o.stack) this.text(x, y + st.size * 1.3, l.b, st2);
      else if (o.align === 'right') this.text(x - w - 5, y, l.b, st2);
      else this.text(x + w + 5, y, l.b, st2);
    }
    return st.size;
  };
  var LAB_ICON = { billTo: 'building-2', shipTo: 'truck', preparedFor: 'user', receivedFrom: 'user', creditTo: 'building-2', vendor: 'store', deliverTo: 'truck',
    consignee: 'truck', customer: 'building-2', payment: 'landmark', notes: 'message-square', termsText: 'file-text', inWords: 'banknote', reason: 'info', enclosures: 'file-text',
    number: 'hash', date: 'calendar', issueDate: 'calendar', dueDate: 'calendar-clock', supplyDate: 'calendar', taxPoint: 'calendar', validUntil: 'calendar-clock',
    deliveryDate: 'truck', placeOfSupply: 'map-pin', poNumber: 'file-text', employee: 'user', period: 'calendar' };
  P.labW = function (key) { var L = this.D.label || {}, l = this.L(key); var st = { f: 'label', size: L.size || 6.6, ls: L.ls || 0, caps: L.caps }; return this.width(l.a, st) + (l.b ? 5 + this.width(l.b, { size: st.size }) : 0); };

  /* =====================================================================
     Parties, meta and the seller block
     ===================================================================== */

  function sellerIds(ctx) {
    var s = ctx.doc.seller || {}, out = [];
    (ctx.C.ids || []).forEach(function (id) {
      var v = String(s[id[0]] || '').trim();
      if (!v || id[0] === 'office' || id[0] === 'director' || id[0] === 'capital' || id[0] === 'legal' || id[0] === 'register' || id[0] === 'rcs') return;
      var par = /\(([^)]+)\)/.exec(id[1]);
      out.push((ctx.labels !== 'en' && ctx.lang && par && !/digits|BN|exports/.test(par[1]) ? par[1] + ':' : shortId(id[1])) + ' ' + v);
    });
    if (ctx.doc.country === 'IN' && s.state && ctx.doc.kind !== 'letter') { var st = D.IN_STATES.filter(function (x) { return x[0] === s.state; })[0]; if (st) out.push('State ' + st[1] + ' (' + st[0] + ')'); }
    return out;
  }
  function shortId(label) { return label.replace(/\s*\(.*\)\s*/, ' ').replace(/\s+$/, '') + ':'; }
  function partyLines(ctx, p, which) {
    p = p || {};
    var out = [];
    if (p.contact) out.push(p.contact);
    String(p.address || '').split(/\r?\n/).forEach(function (l) { if (l.trim()) out.push(l.trim()); });
    if (p.email) out.push(p.email);
    if (p.phone) out.push(p.phone);
    var c = ctx.doc.country;
    if (which !== 'ship') {
      if (c === 'IN') {
        if (p.gstin) out.push('GSTIN: ' + p.gstin);
        if (p.state) { var st = D.IN_STATES.filter(function (x) { return x[0] === p.state; })[0]; if (st) out.push('State: ' + st[1] + ', code ' + st[0]); }
      } else {
        var idv = p.vat || p.taxId || p.abn || p.trn || p.cnpj || p.gstReg;
        if (idv) out.push((ctx.C.buyerId || 'Tax ID') + ': ' + idv);
      }
    }
    return out;
  }
  function honor(ctx, name) {
    if (!name) return '';
    if (ctx.doc.country === 'JP' && ctx.labels !== 'en' && ctx.fonts.cjk !== 'missing' && !/(御中|様)$/.test(name)) return name + (/(株式会社|有限会社|Co\.|Ltd|K\.K\.|Inc)/i.test(name) ? ' 御中' : ' 様');
    return name;
  }
  /* a party block: label, name, lines. returns height */
  function partyBlock(ctx, x, y, w, key, p, which, o) {
    o = o || {};
    var col = o.col || ctx.col, yy = y;
    ctx.lab(x, yy + 6, key, { color: o.labelColor });
    yy += 6 + 9;
    var name = honor(ctx, (p && p.name) || '');
    if (name) yy += ctx.para(x, yy, name, { f: 'bold', size: ctx.bs + 1.2, color: col.ink }, w, 1.3);
    partyLines(ctx, p, which).forEach(function (l) { yy += ctx.para(x, yy, l, { size: ctx.bs, color: col.muted }, w, 1.42); });
    return yy - y;
  }
  function partyHeight(ctx, w, key, p, which) {
    var h = 15, name = honor(ctx, (p && p.name) || '');
    if (name) h += ctx.paraHeight(name, { f: 'bold', size: ctx.bs + 1.2 }, w, 1.3);
    partyLines(ctx, p, which).forEach(function (l) { h += ctx.paraHeight(l, { size: ctx.bs }, w, 1.42); });
    return h;
  }

  function metaRows(ctx) {
    var doc = ctx.doc, K = D.KINDS[doc.kind] || {}, rows = [];
    var num = String(doc.number || '').trim();
    if (doc.kind === 'letter') return rows;
    if (num) rows.push(['number', num]);
    if (D.isoOk(doc.date)) rows.push([doc.kind === 'tax-invoice' || doc.kind === 'invoice' ? 'issueDate' : 'date', ctx.date(doc.date)]);
    if ((doc.kind === 'tax-invoice' || doc.kind === 'invoice') && D.isoOk(doc.supplyDate) && (doc.supplyDate !== doc.date || ctx.C.eu || doc.country === 'JP')) rows.push([doc.country === 'GB' ? 'taxPoint' : 'supplyDate', ctx.date(doc.supplyDate)]);
    if (K.due && D.isoOk(doc.due)) rows.push(['dueDate', ctx.date(doc.due)]);
    if (K.valid && D.isoOk(doc.valid)) rows.push(['validUntil', ctx.date(doc.valid)]);
    if (K.delivery && D.isoOk(doc.deliveryDate)) rows.push(['deliveryDate', ctx.date(doc.deliveryDate)]);
    if (doc.kind === 'credit-note' && doc.original) rows.push(['original', doc.original + (D.isoOk(doc.originalDate) ? ' · ' + ctx.date(doc.originalDate) : '')]);
    if (doc.reference && doc.kind !== 'purchase-order' && /^(sale|delivery|packing)$/.test(K.items)) rows.push(['poNumber', doc.reference]);
    if (doc.country === 'IN' && (doc.kind === 'tax-invoice' || doc.kind === 'credit-note' || doc.kind === 'proforma' || doc.kind === 'delivery-note')) {
      var pos = (doc.tax && doc.tax.pos) || (doc.buyer && doc.buyer.state) || '';
      var st = D.IN_STATES.filter(function (x) { return x[0] === pos; })[0];
      if (st) rows.push(['placeOfSupply', st[1] + ' (' + st[0] + ')']);
      if (doc.kind === 'tax-invoice' || doc.kind === 'credit-note') rows.push(['reverseCharge', doc.tax && doc.tax.reverseCharge ? 'Yes' : 'No']);
    }
    if (doc.kind === 'tax-invoice' && doc.country === 'CA' && doc.tax && doc.tax.province) rows.push(['placeOfSupply', (D.CA_PROVINCES[doc.tax.province] || {}).name || doc.tax.province]);
    if (doc.currency && doc.currency !== ctx.C.cur) rows.push(['Currency', doc.currency]);
    if (doc.kind === 'statement' && D.isoOk(doc.periodFrom)) rows.push(['period', ctx.date(doc.periodFrom) + ' – ' + ctx.date(doc.date)]);
    if (doc.irn) rows.push(['IRN', doc.irn]);
    return rows;
  }
  function metaLabel(ctx, key) { return D.EN[key] != null ? ctx.L(key) : { a: key, b: null }; }
  /* two columns: label left (muted), value right. align 'right' puts the whole block flush right. returns height */
  function metaTable(ctx, x, y, w, rows, o) {
    o = o || {};
    var yy = y, step = ctx.bs * 1.62;
    rows.forEach(function (r) {
      var l = metaLabel(ctx, r[0]);
      var lt = l.b ? l.a + ' / ' + l.b : l.a;
      var vw = w * 0.56;
      var lines = ctx.wrap(r[1], { f: 'bold' }, vw);
      ctx.text(x, yy + ctx.bs * 0.9, lt, { size: ctx.bs - 0.6, color: o.labelColor || ctx.col.muted });
      lines.forEach(function (ln, i) { ctx.text(x + w, yy + ctx.bs * 0.9 + i * ctx.bs * 1.3, ln, { f: 'bold', align: 'right', color: o.valueColor || ctx.col.ink }); });
      yy += step + (lines.length - 1) * ctx.bs * 1.3;
    });
    return yy - y;
  }
  function metaTableHeight(ctx, w, rows) {
    var h = 0, step = ctx.bs * 1.62;
    rows.forEach(function (r) { h += step + (ctx.wrap(r[1], { f: 'bold' }, w * 0.56).length - 1) * ctx.bs * 1.3; });
    return h;
  }
  /* a horizontal strip: label over value, in equal columns */
  function metaStrip(ctx, x, y, w, rows, o) {
    o = o || {};
    rows = rows.slice(0, 5);
    if (!rows.length) return 0;
    var n = rows.length, cw = w / n, h = 0;
    var L = ctx.D.label || {};
    rows.forEach(function (r, i) {
      var cx = x + i * cw;
      var ml = metaLabel(ctx, r[0]);
      var lsz = L.size || 6.6, room = cw - 10 - (ctx.D.icons && LAB_ICON[r[0]] ? 12 : 0);
      while (lsz > 5.2 && ctx.width(ml.a, { f: 'label', size: lsz, ls: L.ls || 0, caps: L.caps }) > room) lsz -= 0.2;
      ctx.lab(cx, y + 6, ml, { single: true, color: o.labelColor, size: lsz, icon: LAB_ICON[r[0]] || false });
      var hh = ctx.para(cx, y + 11, r[1], { f: 'bold', size: ctx.bs + 0.6, color: o.valueColor || ctx.col.ink }, cw - 10, 1.3);
      h = Math.max(h, 11 + hh);
    });
    return h + 4;
  }

  function initials(name) {
    var w = String(name || '').replace(/\(.*?\)/g, '').replace(/[&+.,]/g, ' ').replace(/\b(LLC|Ltd|Limited|Inc|GmbH|SAS|B\.V\.|BV|Pvt|Pte|Pty|LLP|plc|AG|S\.A\.|Ltda|K\.K\.|Co\.?|Company|and|&|the|of)\b\.?/gi, ' ').trim().split(/\s+/).filter(Boolean);
    var s = w.slice(0, 2).map(function (x) { return Array.from(x)[0]; }).join('');
    return s.toUpperCase() || '·';
  }
  function logoSize(ctx, maxW, maxH) {
    var r = Number(ctx.doc.logoRatio) || 2.5;
    var h = maxH, w = h * r;
    if (w > maxW) { w = maxW; h = w / r; }
    return { w: w, h: h };
  }

  /* seller block: logo or name, address, contact, ids. align left/right/center. o.inv for band colours */
  function sellerBlock(ctx, x, y, w, align, o) {
    o = o || {};
    var doc = ctx.doc, s = doc.seller || {}, col = o.colors || ctx.col, yy = y;
    var ax = align === 'right' ? x + w : align === 'center' ? x + w / 2 : x;
    if (doc.logo && !o.noLogo) {
      var ls = logoSize(ctx, Math.min(w, 170), o.logoH || 40);
      var lx = align === 'right' ? x + w - ls.w : align === 'center' ? x + (w - ls.w) / 2 : x;
      ctx.image(doc.logo, lx, yy, ls.w, ls.h);
      yy += ls.h + 10;
    }
    var name = s.name || 'Your business name';
    var nameSt = o.nameStyle || { f: 'bold', size: ctx.bs + 3 };
    nameSt = Object.assign({ color: col.ink, align: align }, nameSt);
    yy += ctx.para(x, yy, name, nameSt, w, 1.22) + 2;
    var lines = [];
    String(s.address || '').split(/\r?\n/).forEach(function (l) { if (l.trim()) lines.push(l.trim()); });
    var contact = [s.email, s.phone, s.website].filter(Boolean);
    var ids = sellerIds(ctx);
    var st = { size: ctx.bs - 0.4, color: col.muted, align: align };
    if (o.oneLine) {
      var all = lines.concat(contact).join('  ·  ');
      if (all) yy += ctx.para(x, yy, all, st, w, 1.45);
      if (ids.length) yy += ctx.para(x, yy, ids.join('  ·  '), st, w, 1.45);
    } else if (ctx.D.icons && LE.docsDesigns && align !== 'center' && !o.noIcons) {
      /* contact lines with icons: the address (pin), e-mail, phone and website, aligned on a hairline grid */
      var isz = Math.max(7, (ctx.bs - 0.4) * 1.12), gap = isz + 5, icol = o.iconColor || (o.colors ? col.muted : (ctx.col.iconC || ctx.col.accentText));
      var rows = [];
      if (lines.length) rows.push(['map-pin', lines.join('\n')]);
      if (s.email) rows.push(['mail', s.email]);
      if (s.phone) rows.push(['phone', s.phone]);
      if (s.website) rows.push(['globe', String(s.website).replace(/^https?:\/\//i, '')]);
      rows.forEach(function (r) {
        var tx = align === 'right' ? x : x + gap, tw = w - gap;
        var lh0 = ctx.para(tx, yy, r[1], st, tw, 1.42);
        var ix = align === 'right' ? x + w - isz : x;
        ctx.icon(r[0], ix, yy + (st.size * 1.42 - isz) / 2 - 0.2, isz, icol);
        yy += lh0;
      });
      ids.forEach(function (l) { yy += ctx.para(x, yy, l, Object.assign({}, st, { color: col.ink }), w, 1.42); });
    } else {
      lines.concat(contact).forEach(function (l) { yy += ctx.para(x, yy, l, st, w, 1.42); });
      ids.forEach(function (l) { yy += ctx.para(x, yy, l, Object.assign({}, st, { color: col.ink }), w, 1.42); });
    }
    return yy - y;
  }

  function titleText(ctx) { return ctx.title; }
  function drawTitle(ctx, x, y, align, o) {
    o = o || {};
    var T = ctx.D.title || {}, t = titleText(ctx);
    if (!t.a) return 0;
    var size = o.size || T.size || 26;
    var fit = o.maxW ? Math.min(size, size * o.maxW / Math.max(1, ctx.width(t.a, { f: 'display', size: size, ls: T.ls, caps: T.caps }))) : size;
    ctx.text(x, y + fit * 0.82, t.a, { f: 'display', size: fit, ls: (T.ls || 0) * fit / size, caps: T.caps, color: o.color || ctx.col.ink, align: align });
    var h = fit * 1.05;
    if (t.b) { ctx.text(x, y + h + 9, t.b, { f: 'label', size: 8, ls: 1.6, caps: true, color: o.color2 || ctx.col.faint, align: align }); h += 14; }
    return h;
  }

  /* =====================================================================
     Page decoration and headers
     ===================================================================== */

  P.decor = function (first) {
    var c = this.col, D0 = this.D, W = this.W, H = this.H;
    if (c.paper) this.rect(0, 0, W, H, { fill: c.paper });
    art(this, 'page', { x: 0, y: 0, w: W, h: H }, first);
    if (D0.header === 'side') { this.rect(0, 0, this.side, H, { fill: c.band }); art(this, 'side', { x: 0, y: 0, w: this.side, h: H }, first); }
    if (D0.frame === 'double') { this.rect(20, 20, W - 40, H - 40, { stroke: c.accent, sw: 0.7 }); this.rect(24, 24, W - 48, H - 48, { stroke: c.accent, sw: 0.3 }); }
    if (D0.frame === 'single') { this.rect(22, 22, W - 44, H - 44, { stroke: c.gilt || c.accent, sw: 0.5 }); }
    if (D0.frame === 'corners') {
      var k = 26, L = 34, col = c.gilt || c.accent, self = this;
      [[k, k, 1, 1], [W - k, k, -1, 1], [k, H - k, 1, -1], [W - k, H - k, -1, -1]].forEach(function (p) {
        self.op({ t: 'line', x1: p[0], y1: p[1], x2: p[0] + L * p[2], y2: p[1], color: col, w: 0.6 });
        self.op({ t: 'line', x1: p[0], y1: p[1], x2: p[0], y2: p[1] + L * p[3], color: col, w: 0.6 });
      });
    }
    if (D0.header === 'stripe' && first) {
      var st = D0.stripes || ['@a'], sw = W / st.length, s2 = this;
      st.forEach(function (x, i) { s2.rect(i * sw, 0, sw + 0.5, 7, { fill: x === '@a' ? c.accent : x }); });
    }
    if (D0.circles && first) { this.circle(W - 40, 30, 96, { fill: c.blob }); this.circle(W - 150, -10, 44, { fill: c.blob2 }); }
    if (D0.arcs && first) { this.circle(-30, H + 10, 120, { fill: c.blob }); this.circle(W + 20, -20, 90, { fill: c.blob2 }); }
    if (D0.footBand) this.rect(0, H - 30, W, 30, { fill: c.band });
    this._deco = true;
    if (D0.season) seasonal(this, first);
    var sm = this.doc.seasonMotif;
    if (first && (sm === 'snow' || sm === 'holly')) {
      /* the optional corner touch, for any design: in the top-right margin, pale */
      var onB = D0.header === 'band' && c.band, cc = onB ? mix(c.band, '#FFFFFF', 0.45) : null;
      if (sm === 'snow') snowflake(this, W - 22, 22, 10, cc || '#BCC8D4', 0.8);
      else holly(this, W - 30, 22, 12, cc || '#9DBBA6', cc || '#E0A3A3');
    }
    this._deco = false;
    watermark(this);
  };
  /* Design art (le-docs-designs.js): vector shapes, gradient bands and photos, drawn under the text of a layer:
     'page' (whole page), 'side' (the side panel), 'band' (a header band, card or panel), 'block' (a header block).
     Items are data on the design: { t, on, all, …params }. Marked as decoration for the legibility checks. */
  function art(ctx, on, box, first) {
    var A = ctx.D.art, X = LE.docsDesigns && LE.docsDesigns.art;
    if (!A || !A.length || !X) return;
    if (first == null) first = ctx.pages.length === 1;
    var was = ctx._deco;
    ctx._deco = true;
    A.forEach(function (it) {
      if ((it.on || 'page') !== on || (!first && !it.all)) return;
      var fn = X[it.t];
      if (fn) { try { fn(ctx, it, box, first); } catch (e) { /* art never stops a document */ } }
    });
    ctx._deco = was;
  }
  /* A big pale diagonal word behind the content: "SAMPLE" for example data, or the person's own (DRAFT, COPY…).
     Pale and thin enough that every line stays readable, and grey in black and white. */
  function watermark(ctx) {
    var doc = ctx.doc, wm = doc.sampleMark ? 'SAMPLE' : String(doc.watermark || '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 18);
    if (!wm) return;
    var cx = ctx.W / 2, cy = ctx.H / 2 + 30, size = 96;
    var w = ctx.width(wm, { f: 'display', size: size, ls: size * 0.08 });
    size = Math.max(28, Math.min(110, size * (ctx.H * 0.78) / Math.max(1, w)));
    ctx.text(cx, cy + size * 0.34, wm, { f: 'display', size: size, ls: size * 0.08, align: 'center', color: doc.sampleMark ? '#C0392B' : ctx.col.ink, alpha: doc.sampleMark ? 0.075 : 0.06, rot: -52, px: cx, py: cy, wm: true });
  }

  /* ---------- seasonal motifs (vector; pale so they fade in black and white; only in strips and margins) ---------- */
  function n2(v) { return Math.round(v * 100) / 100; }
  function pathOp(ctx, d, o) { ctx.op({ t: 'path', d: d, fill: o.fill || null, stroke: o.stroke || null, sw: o.sw || 0.6 }); }
  function snowflake(ctx, cx, cy, r, color, w) {
    for (var k = 0; k < 6; k++) {
      var a = Math.PI / 3 * k - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      ctx.op({ t: 'line', x1: cx, y1: cy, x2: cx + ca * r, y2: cy + sa * r, color: color, w: w });
      [0.55, 0.8].forEach(function (f, i) {
        var bx = cx + ca * r * f, by = cy + sa * r * f, bl = r * (i ? 0.2 : 0.3);
        [-1, 1].forEach(function (s) { var b = a + s * Math.PI / 4; ctx.op({ t: 'line', x1: bx, y1: by, x2: bx + Math.cos(b) * bl, y2: by + Math.sin(b) * bl, color: color, w: w * 0.85 }); });
      });
    }
  }
  function leaf(ctx, x, y, L, wd, ang, fill) {
    var pts = [[0, 0], [L * 0.17, -wd], [L * 0.33, -wd * 0.5], [L * 0.5, -wd * 1.1], [L * 0.67, -wd * 0.5], [L * 0.83, -wd], [L, 0], [L * 0.83, wd], [L * 0.67, wd * 0.5], [L * 0.5, wd * 1.1], [L * 0.33, wd * 0.5], [L * 0.17, wd]];
    var c = Math.cos(ang), s = Math.sin(ang);
    var P2 = pts.map(function (p) { return [n2(x + p[0] * c - p[1] * s), n2(y + p[0] * s + p[1] * c)]; });
    var d = 'M' + P2[0][0] + ' ' + P2[0][1];
    for (var i = 1; i < P2.length; i += 2) { var q = P2[i], e = P2[(i + 1) % P2.length]; d += 'Q' + q[0] + ' ' + q[1] + ' ' + e[0] + ' ' + e[1]; }
    pathOp(ctx, d + 'Z', { fill: fill });
  }
  function holly(ctx, cx, cy, s, leafC, berryC) {
    leaf(ctx, cx, cy, s * 1.5, s * 0.36, Math.PI * 0.92, leafC);
    leaf(ctx, cx, cy, s * 1.5, s * 0.36, Math.PI * 0.12, leafC);
    leaf(ctx, cx, cy, s * 1.2, s * 0.3, Math.PI * 0.52, leafC);
    [[-0.18, -0.12], [0.2, -0.1], [0.02, 0.18]].forEach(function (b) { ctx.circle(cx + b[0] * s, cy + b[1] * s, s * 0.17, { fill: berryC }); });
  }
  function star(ctx, cx, cy, r, fill) {
    var d = '';
    for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; d += (k ? 'L' : 'M') + n2(cx + Math.cos(a) * rr) + ' ' + n2(cy + Math.sin(a) * rr); }
    pathOp(ctx, d + 'Z', { fill: fill });
  }
  function pine(ctx, cx, base, h, fill) {
    var w = h * 0.62, d = '';
    [[0, 0.42, 1], [0.24, 0.72, 0.8], [0.5, 1, 0.58]].forEach(function (t) {
      var top = base - h * (0.14 + t[1] * 0.86), bot = base - h * (0.14 + t[0] * 0.86), hw = w * t[2] / 2;
      d += 'M' + n2(cx) + ' ' + n2(top) + 'L' + n2(cx + hw) + ' ' + n2(bot) + 'L' + n2(cx - hw) + ' ' + n2(bot) + 'Z';
    });
    pathOp(ctx, d, { fill: fill });
    ctx.rect(cx - h * 0.05, base - h * 0.15, h * 0.1, h * 0.15, { fill: fill });
  }
  function bauble(ctx, cx, top, len, r, fill, line) {
    ctx.op({ t: 'line', x1: cx, y1: top, x2: cx, y2: top + len, color: line, w: 0.5 });
    ctx.rect(cx - r * 0.32, top + len, r * 0.64, r * 0.4, { fill: line });
    ctx.circle(cx, top + len + r * 0.4 + r * 0.92, r, { fill: fill });
    pathOp(ctx, 'M' + n2(cx - r * 0.55) + ' ' + n2(top + len + r * 1.2) + 'Q' + n2(cx - r * 0.5) + ' ' + n2(top + len + r * 0.65) + ' ' + n2(cx) + ' ' + n2(top + len + r * 0.6), { stroke: '#FFFFFF', sw: r * 0.16 });
  }
  /* a pine branch in fine line art (gold-foil look in colour, a pale line in black and white) */
  function branch(ctx, x0, y0, x1, y1, bend, color) {
    var mx = (x0 + x1) / 2 + bend[0], my = (y0 + y1) / 2 + bend[1];
    pathOp(ctx, 'M' + n2(x0) + ' ' + n2(y0) + 'Q' + n2(mx) + ' ' + n2(my) + ' ' + n2(x1) + ' ' + n2(y1), { stroke: color, sw: 0.7 });
    for (var t = 0.08; t < 0.98; t += 0.075) {
      var px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
      var dx = 2 * (1 - t) * (mx - x0) + 2 * t * (x1 - mx), dy = 2 * (1 - t) * (my - y0) + 2 * t * (y1 - my), len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len, uy = dy / len, nl = 7 * (1 - t * 0.45);
      [-1, 1].forEach(function (s) { ctx.op({ t: 'line', x1: px, y1: py, x2: px + (ux * 0.55 - uy * s * 0.85) * nl, y2: py + (uy * 0.55 + ux * s * 0.85) * nl, color: color, w: 0.5 }); });
    }
    ctx.circle(x1, y1, 2.2, { stroke: color, sw: 0.6 });
  }
  function seasonal(ctx, first, inBand) {
    var c = ctx.col, W = ctx.W, H = ctx.H, d1 = c.deco || c.accent, d2 = c.deco2 || d1;
    var onBand = function (x) { return c.band ? mix(x, c.band, 0.3) : x; };
    (ctx.D.season.motifs || []).forEach(function (m) {
      var foot = /-foot$/.test(m);
      if (!first && !foot) return;
      if (!!inBand !== /-band$/.test(m)) return;
      switch (m) {
        case 'holly-band': holly(ctx, 26, 18, 10, onBand(d2), onBand('#D0646A')); holly(ctx, W - 30, 16, 8, onBand(d2), onBand('#D0646A')); [[W * 0.36, 12], [W * 0.5, 20], [W * 0.64, 12]].forEach(function (p) { star(ctx, p[0], p[1], 2.6, onBand(d1)); }); break;
        case 'holly-foot': holly(ctx, 26, H - 22, 9, d2, mix(d1, '#FFFFFF', 0.25)); holly(ctx, W - 30, H - 22, 9, d2, mix(d1, '#FFFFFF', 0.25)); break;
        case 'snow-band': [[40, 16, 6], [118, 26, 4], [W * 0.5, 14, 5], [W - 150, 24, 4], [W - 44, 15, 6]].forEach(function (p) { snowflake(ctx, p[0], p[1], p[2], onBand(d1), 0.7); }); break;
        case 'snow-top': [[30, 22, 7], [92, 14, 4], [W * 0.42, 18, 4.5], [W * 0.62, 12, 3.5], [W - 96, 20, 5], [W - 30, 14, 7]].forEach(function (p, i) { snowflake(ctx, p[0], p[1], p[2], i % 2 ? d2 : d1, 0.7); }); break;
        case 'snow-foot': snowflake(ctx, 24, H - 22, 7, d1, 0.7); snowflake(ctx, W - 24, H - 22, 7, d1, 0.7); break;
        case 'stars-top': [[28, 22, 6], [64, 12, 3], [W - 64, 12, 3], [W - 28, 22, 6]].forEach(function (p) { star(ctx, p[0], p[1], p[2], d1); }); break;
        case 'stars-foot': star(ctx, 24, H - 22, 5, d1); star(ctx, W - 24, H - 22, 5, d1); break;
        case 'confetti-top':
          for (var i = 0; i < 26; i++) { var x = 14 + (W - 28) * ((i * 37) % 26) / 25, y = 8 + ((i * 13) % 7) * 4; if (i % 3) ctx.circle(x, y, 1.6 + (i % 2), { fill: i % 2 ? d1 : d2 }); else star(ctx, x, y, 3.6, d1); }
          break;
        case 'confetti-foot': star(ctx, 24, H - 22, 4, d1); ctx.circle(34, H - 14, 1.6, { fill: d2 }); star(ctx, W - 24, H - 22, 4, d1); ctx.circle(W - 34, H - 14, 1.6, { fill: d2 }); break;
        case 'baubles': [[W - 124, 18, 5, d2], [W - 98, 26, 7, d1], [W - 72, 12, 4.5, d2], [W - 48, 22, 6, d1]].forEach(function (p) { bauble(ctx, p[0], 0, p[1], p[2], p[3], mix(d1, '#FFFFFF', 0.2)); }); break;
        case 'dots-foot': [[20, 0], [30, 1], [40, 0]].forEach(function (p) { ctx.circle(p[0], H - 20, 2.4, { fill: p[1] ? d2 : d1 }); ctx.circle(W - p[0], H - 20, 2.4, { fill: p[1] ? d2 : d1 }); }); break;
        case 'garland-top':
          var gd = 'M0 6', n = 12, sw = W / n;
          for (var k = 0; k < n; k++) gd += 'Q' + n2(sw * k + sw / 2) + ' 26 ' + n2(sw * (k + 1)) + ' 6';
          pathOp(ctx, gd, { stroke: d2, sw: 1.1 });
          for (var j = 1; j < n; j++) ctx.circle(sw * j, 7, 2.6, { fill: j % 2 ? d1 : mix(d1, '#E7C26B', 0.6) });
          break;
        case 'ribbon-left':
          ctx.rect(16, 0, 7, H, { fill: mix(d1, '#FFFFFF', 0.35) });
          pathOp(ctx, 'M19.5 70C6 56 4 78 19.5 72C35 78 33 56 19.5 70Z', { fill: d1 });
          pathOp(ctx, 'M19.5 72L12 92L16 90L19.5 96L23 90L27 92Z', { fill: mix(d1, '#FFFFFF', 0.15) });
          ctx.circle(19.5, 71, 2.6, { fill: c.deco2 || d1 });
          break;
        case 'pines-foot': [[20, 12], [32, 16], [44, 11]].forEach(function (p) { pine(ctx, p[0], H - 12, p[1], d1); pine(ctx, W - p[0], H - 12, p[1], d1); }); break;
        case 'lineart-foot': branch(ctx, 12, H - 12, 40, H - 30, [4, -6], d1); branch(ctx, W - 12, H - 12, W - 40, H - 30, [-4, -6], d1); break;
        case 'lineart-corners': branch(ctx, 26, 24, 104, 30, [0, 10], d1); branch(ctx, 24, 26, 31, 104, [9, 0], d1); branch(ctx, W - 26, 24, W - 104, 30, [0, 10], d1); branch(ctx, W - 24, 26, W - 31, 104, [-9, 0], d1); break;
        case 'candy-foot':
          for (var q = 0; q < 6; q++) { pathOp(ctx, 'M' + n2(14 + q * 8) + ' ' + n2(H - 12) + 'L' + n2(18 + q * 8) + ' ' + n2(H - 12) + 'L' + n2(22 + q * 8) + ' ' + n2(H - 20) + 'L' + n2(18 + q * 8) + ' ' + n2(H - 20) + 'Z', { fill: d1 }); pathOp(ctx, 'M' + n2(W - 62 + q * 8) + ' ' + n2(H - 12) + 'L' + n2(W - 58 + q * 8) + ' ' + n2(H - 12) + 'L' + n2(W - 54 + q * 8) + ' ' + n2(H - 20) + 'L' + n2(W - 58 + q * 8) + ' ' + n2(H - 20) + 'Z', { fill: d1 }); }
          break;
      }
    });
  }
  P.contHeader = function () {
    var s = this.doc.seller || {};
    var y = this.M.t;
    this.text(this.x0, y + 9, s.name || '', { f: 'bold', size: this.bs + 0.5 });
    this.text(this.x1, y + 9, this.title.a + (this.doc.number ? '  ' + this.doc.number : '') + ' · ' + this.L('continued').a, { size: this.bs - 0.5, color: this.col.muted, align: 'right' });
    this.hline(this.x0, this.x1, y + 18, this.col.rule, 0.5);
    this.y = y + 32;
    if (this.D.header === 'side') this.sideCont();
  };
  P.sideCont = function () {
    var c = this.col, s = this.doc.seller || {};
    this.para(24, 52, s.name || '', { f: 'bold', size: this.bs + 1, color: c.bandInk }, this.side - 48, 1.25);
  };

  /* header styles. Each leaves ctx.y below the header and says whether the meta rows are already shown */
  var HEADERS = {
    letter: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t;
      var rw = Math.min(250, w * 0.46);
      var lw = w - rw - 24;
      var lh = 0;
      if (D0.monogram && !ctx.doc.logo) {
        ctx.circle(x0 + 20, y + 20, 20, { stroke: c.gilt || c.accent, sw: 0.8 });
        ctx.text(x0 + 20, y + 26.5, initials((ctx.doc.seller || {}).name), { f: 'display', size: 16, color: c.accent, align: 'center', ls: 1 });
        lh = 50;
      }
      lh += sellerBlock(ctx, x0, y + lh, lw, 'left', { nameStyle: { f: 'display', size: Math.min(17, ctx.bs + 8) } });
      var th = drawTitle(ctx, x1, y, 'right', { color: c.accentText, maxW: rw });
      var rows = metaRows(ctx);
      var mh = metaTable(ctx, x1 - rw, y + th + 12, rw, rows);
      var h = Math.max(lh, th + 12 + mh);
      ctx.y = y + h + 14;
      if (!D0.noRule) {
        ctx.hline(x0, x1, ctx.y, D0.doubleRule ? c.accent : c.ink, D0.doubleRule ? 1.2 : 0.8);
        if (D0.doubleRule) ctx.hline(x0, x1, ctx.y + 3, c.accent, 0.4);
      }
      ctx.y += 18;
      return { meta: true };
    },
    band: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0;
      var inv = { ink: c.bandInk, muted: c.bandMuted, accent: c.bandInk };
      var bh = D0.bandH || 120;
      /* measure first: the band grows with a long address */
      var tmp = ctx.page.ops.length;
      var sh = sellerBlock(ctx, x0, 34, w * 0.55, 'left', { colors: inv, nameStyle: { f: 'display', size: 17 }, logoH: 34 });
      var sellerOps = ctx.page.ops.splice(tmp);
      bh = Math.max(bh, sh + 34 + 26);
      ctx.rect(0, 0, ctx.W, bh, { fill: c.band });
      art(ctx, 'band', { x: 0, y: 0, w: ctx.W, h: bh }, true);
      if (ctx.D.season) { ctx._deco = true; seasonal(ctx, true, true); ctx._deco = false; }
      sellerOps.forEach(function (o) { ctx.page.ops.push(o); });
      drawTitle(ctx, x1, 36, 'right', { color: c.bandInk, color2: c.bandMuted, maxW: w * 0.4 });
      var num = String(ctx.doc.number || '');
      if (num) ctx.text(x1, bh - 24, num, { f: 'label', size: 9, ls: 1.2, color: c.bandMuted, align: 'right' });
      ctx.y = bh + 26;
      return { meta: false, number: !!num };
    },
    card: function (ctx) {
      var c = ctx.col, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t - 8;
      var inv = { ink: c.bandInk, muted: c.bandMuted, accent: c.bandInk };
      var tmp = ctx.page.ops.length;
      var sh = sellerBlock(ctx, x0 + 22, y + 22, w * 0.52, 'left', { colors: inv, nameStyle: { f: 'display', size: 16 }, logoH: 32 });
      var ops = ctx.page.ops.splice(tmp);
      var bh = Math.max(116, sh + 44);
      ctx.rect(x0, y, w, bh, { fill: c.band, r: ctx.D.radius || 12 });
      art(ctx, 'band', { x: x0, y: y, w: w, h: bh, r: ctx.D.radius || 12 }, true);
      ops.forEach(function (o) { ctx.page.ops.push(o); });
      drawTitle(ctx, x1 - 22, y + 22, 'right', { color: c.bandInk, color2: c.bandMuted, maxW: w * 0.38 });
      if (ctx.doc.number) ctx.text(x1 - 22, y + bh - 22, ctx.doc.number, { f: 'bold', size: 9.5, color: c.bandInk, align: 'right' });
      ctx.y = y + bh + 26;
      return { meta: false, number: !!ctx.doc.number };
    },
    center: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, cx = (x0 + x1) / 2, y = ctx.M.t + 6, s = ctx.doc.seller || {};
      if (ctx.doc.logo) { var ls = logoSize(ctx, 150, 44); ctx.image(ctx.doc.logo, cx - ls.w / 2, y, ls.w, ls.h); y += ls.h + 12; }
      else if (D0.monogram) {
        ctx.circle(cx, y + 22, 22, { stroke: c.accent, sw: 0.7 });
        ctx.circle(cx, y + 22, 19.5, { stroke: c.accent, sw: 0.3 });
        ctx.text(cx, y + 29, initials(s.name), { f: 'display', size: 17, color: c.accent, align: 'center', ls: 1.5 });
        y += 56;
      }
      ctx.para(x0, y, s.name || 'Your business name', { f: 'display', size: 15, ls: 3.2, caps: true, align: 'center', color: c.ink }, w, 1.25);
      y += ctx.paraHeight(s.name || 'Your business name', { f: 'display', size: 15, ls: 3.2, caps: true }, w, 1.25) + 4;
      var addr = String(s.address || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var line1 = addr.concat([s.email, s.phone, s.website].filter(Boolean)).join('  ·  ');
      if (line1) y += ctx.para(x0 + 20, y, line1, { size: ctx.bs - 0.6, color: c.muted, align: 'center', ls: 0.2 }, w - 40, 1.5);
      var ids = sellerIds(ctx);
      if (ids.length) y += ctx.para(x0 + 20, y, ids.join('  ·  '), { size: ctx.bs - 0.6, color: c.muted, align: 'center' }, w - 40, 1.5);
      y += 12;
      /* ornament: hairline, diamond, hairline */
      if (D0.ornament || D0.monogram) {
        ctx.hline(cx - 120, cx - 8, y, c.accent, 0.5); ctx.hline(cx + 8, cx + 120, y, c.accent, 0.5);
        ctx.op({ t: 'diamond', cx: cx, cy: y, r: 3, fill: c.accent });
      } else ctx.hline(x0, x1, y, c.rule, 0.5);
      y += 18;
      y += drawTitle(ctx, cx, y, 'center', { color: c.ink, maxW: w * 0.9 }) + 8;
      var rows = metaRows(ctx);
      var bits = rows.slice(0, 3).map(function (r) { var l = metaLabel(ctx, r[0]); return l.a + ' ' + r[1]; });
      if (bits.length) { ctx.text(cx, y + 8, bits.join('    ·    '), { size: ctx.bs - 0.2, color: c.muted, align: 'center', ls: 0.3 }); y += 14; }
      ctx.y = y + 22;
      return { meta: true, rest: rows.slice(3) };
    },
    side: function (ctx) {
      var c = ctx.col, sw = ctx.side, x = 26, w = sw - 50, y = 44;
      var inv = { ink: c.bandInk, muted: c.sideMuted || mix(c.bandInk, c.band, 0.28), accent: c.bandMuted };
      if (ctx.doc.logo) { var ls = logoSize(ctx, w, 38); ctx.image(ctx.doc.logo, x, y, ls.w, ls.h); y += ls.h + 14; }
      y += ctx.para(x, y, (ctx.doc.seller || {}).name || 'Your business name', { f: 'display', size: 15, color: c.bandInk }, w, 1.2) + 10;
      ctx.hline(x, x + 24, y, c.bandMuted, 0.8); y += 14;
      var s = ctx.doc.seller || {};
      String(s.address || '').split(/\r?\n/).concat([s.email, s.phone, s.website]).forEach(function (l) { if (l && String(l).trim()) y += ctx.para(x, y, String(l).trim(), { size: ctx.bs - 0.6, color: inv.muted }, w, 1.45); });
      y += 6;
      sellerIds(ctx).forEach(function (l) { y += ctx.para(x, y, l, { size: ctx.bs - 0.8, color: inv.ink }, w, 1.45); });
      y += 22;
      metaRows(ctx).forEach(function (r) {
        var l = metaLabel(ctx, r[0]);
        ctx.text(x, y + 6, l.a, { f: 'label', size: 6.2, ls: 1.3, caps: true, color: c.bandMuted });
        y += 10;
        y += ctx.para(x, y, r[1], { f: 'bold', size: ctx.bs, color: c.bandInk }, w, 1.35) + 8;
      });
      ctx.sideY = y;
      /* main column: title */
      var my = ctx.M.t + 6;
      my += drawTitle(ctx, ctx.x0, my, 'left', { color: c.ink, maxW: ctx.x1 - ctx.x0 });
      ctx.hline(ctx.x0, ctx.x0 + 36, my + 10, c.accent, 1.6);
      ctx.y = my + 30;
      return { meta: true };
    },
    title: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t;
      var centered = D0.titleAlign === 'center';
      var h;
      if (centered) {
        var sh0 = sellerBlock(ctx, x0, y, w, 'center', { nameStyle: { f: 'bold', size: ctx.bs + 2.5, ls: 2, caps: true }, oneLine: true, logoH: 34 });
        y += sh0 + 26;
        h = drawTitle(ctx, (x0 + x1) / 2, y, 'center', { color: c.ink, maxW: w });
        y += h + 12;
        ctx.hline(x0, x1, y, c.ink, 0.6);
        ctx.y = y + 16;
      } else {
        var tw = w * 0.55;
        h = drawTitle(ctx, x0, y - 4, 'left', { color: D0.bigNumber ? c.accent : c.ink, maxW: tw });
        if (D0.dot && ctx.title.a) ctx.circle(x0 + ctx.width(ctx.title.a, { f: 'display', size: D0.title.size, ls: D0.title.ls }) + 9, y + D0.title.size * 0.74, 4.5, { fill: c.accent });
        var sh = sellerBlock(ctx, x0 + tw + 20, y, w - tw - 20, 'right', { nameStyle: { f: 'bold', size: ctx.bs + 2 }, logoH: 34 });
        if (D0.bigNumber && ctx.doc.number) { ctx.text(x0, y + h + 16, ctx.doc.number, { f: 'display', size: 15, color: c.ink }); h += 22; }
        y += Math.max(h, sh) + 16;
        if (D0.newsRule) { ctx.hline(x0, x1, y, c.ink, 2.2); ctx.hline(x0, x1, y + 4, c.ink, 0.5); y += 6; }
        else ctx.hline(x0, x1, y, D0.thinRules ? c.rule : c.ink, D0.thinRules ? 0.5 : 1.2);
        ctx.y = y + 16;
      }
      if (D0.meta === 'strip' || !centered) {
        var rows = metaRows(ctx).filter(function (r) { return !(D0.bigNumber && r[0] === 'number'); });
        var sh2 = metaStrip(ctx, x0, ctx.y, w, rows.slice(0, 5));
        ctx.y += sh2 + 18;
        return { meta: true, rest: rows.slice(5) };
      }
      return { meta: false };
    },
    stripe: function (ctx) {
      ctx.M.t += 10;
      var r = HEADERS.letterStrip(ctx);
      return r;
    },
    letterStrip: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t;
      var sh = sellerBlock(ctx, x0, y, w * 0.55, 'left', { nameStyle: { f: 'bold', size: ctx.bs + 3.5 } });
      var th = drawTitle(ctx, x1, y, 'right', { color: c.accentText, maxW: w * 0.4 });
      y += Math.max(sh, th) + 20;
      if (D0.meta === 'strip') {
        ctx.rect(x0, y, w, 1, { fill: c.rule });
        var rows = metaRows(ctx);
        var h = metaStrip(ctx, x0, y + 12, w, rows.slice(0, 5));
        y += 12 + h + 4;
        ctx.rect(x0, y, w, 1, { fill: c.rule });
        ctx.y = y + 22;
        return { meta: true, rest: rows.slice(5) };
      }
      ctx.y = y;
      return { meta: false };
    },
    block: function (ctx) {
      var c = ctx.col, D0 = ctx.D, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t;
      var bw = Math.min(214, w * 0.4), bx = x1 - bw;
      var sh = sellerBlock(ctx, x0, y, w - bw - 28, 'left', { nameStyle: { f: 'bold', size: ctx.bs + 3.5 } });
      var t = ctx.title;
      var K = D.KINDS[ctx.doc.kind] || {};
      var showTotal = K.items === 'sale';
      var tt = showTotal ? D.totals(ctx.doc) : null;
      var bh = 108 + (t.b ? 12 : 0);
      ctx.rect(bx, y - 4, bw, bh, { fill: c.band, r: D0.radius || 6 });
      art(ctx, 'block', { x: bx, y: y - 4, w: bw, h: bh, r: D0.radius || 6 }, true);
      drawTitle(ctx, bx + 18, y + 12, 'left', { color: c.bandInk, color2: c.bandMuted, size: Math.min(D0.title.size, 22), maxW: bw - 36 });
      if (ctx.doc.number) ctx.text(bx + 18, y + 54 + (t.b ? 12 : 0), ctx.doc.number, { f: 'bold', size: 9, color: c.bandMuted });
      if (tt) {
        var lab = ctx.doc.kind === 'quote' || ctx.doc.kind === 'estimate' ? 'total' : 'totalDue';
        ctx.text(bx + 18, y + 74 + (t.b ? 12 : 0), ctx.L(lab).a, { f: 'label', size: 6.4, ls: 1, caps: true, color: c.bandMuted });
        ctx.text(bx + bw - 18, y + 94 + (t.b ? 12 : 0), ctx.money(tt.due != null && ctx.doc.kind === 'invoice' || ctx.doc.kind === 'tax-invoice' ? tt.due : tt.total), { f: 'display', size: 15, color: c.bandInk, align: 'right' });
      }
      y += Math.max(sh, bh) + 22;
      ctx.y = y;
      return { meta: false, number: !!ctx.doc.number };
    },
    split: function (ctx) {
      var c = ctx.col, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0;
      var pw = ctx.W * 0.46;
      var tmp = ctx.page.ops.length;
      var sh = sellerBlock(ctx, pw + 26, 40, x1 - pw - 26, 'right', { nameStyle: { f: 'bold', size: ctx.bs + 3 } });
      var ops = ctx.page.ops.splice(tmp);
      var ph = Math.max(150, sh + 40 + 24);
      ctx.rect(0, 0, pw, ph, { fill: c.band });
      art(ctx, 'band', { x: 0, y: 0, w: pw, h: ph }, true);
      ops.forEach(function (o) { ctx.page.ops.push(o); });
      drawTitle(ctx, x0, 44, 'left', { color: c.bandInk, color2: c.bandMuted, maxW: pw - x0 - 24 });
      if (ctx.doc.number) ctx.text(x0, ph - 26, ctx.doc.number, { f: 'bold', size: 10, color: c.bandInk });
      ctx.hline(pw, ctx.W, ph, c.rule, 0.5);
      ctx.y = ph + 24;
      return { meta: false, number: !!ctx.doc.number };
    }
  };

  /* Parties row: bill to (and ship to) on the left, meta on the right when the header did not show it */
  function partiesRow(ctx, hdr, blocks) {
    var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.y;
    var rows = hdr.meta ? (hdr.rest || []) : metaRows(ctx).filter(function (r) { return !(hdr.number && r[0] === 'number'); });
    var mw = rows.length ? Math.min(240, w * 0.42) : 0;
    var avail = w - (mw ? mw + 28 : 0);
    var bw = blocks.length > 1 ? (avail - 20) / 2 : Math.min(avail, 300);
    var hs = blocks.map(function (b) { return partyHeight(ctx, bw, b[0], b[1], b[2]); });
    var mh = rows.length ? metaTableHeight(ctx, mw, rows) : 0;
    var h = Math.max(mh, Math.max.apply(null, [0].concat(hs)));
    ctx.ensure(h + 10);
    y = ctx.y;
    blocks.forEach(function (b, i) { partyBlock(ctx, x0 + i * (bw + 20), y, bw, b[0], b[1], b[2]); });
    if (rows.length) metaTable(ctx, x1 - mw, y, mw, rows);
    ctx.y = y + h + 20;
  }

  /* =====================================================================
     Tables
     ===================================================================== */

  /* cols: [{ key, label:{a,b}, align, flex (desc) or min }]; rows: [{ cells: { key: text }, sub: { key: text }, strong }] */
  function table(ctx, cols, rows, o) {
    o = o || {};
    var c = ctx.col, style = o.style || ctx.D.table || 'rule', x0 = o.x0 != null ? o.x0 : ctx.x0, x1 = o.x1 != null ? o.x1 : ctx.x1, w = x1 - x0;
    var size = o.size || (cols.length > 7 ? ctx.bs - 1.2 : cols.length > 5 ? ctx.bs - 0.5 : ctx.bs);
    var pad = style === 'grid' ? 5 : style === 'open' ? 6 : 7;
    var headSize = Math.max(6, size - 1.4);
    var L = ctx.D.label || {};
    var headCaps = L.caps !== false && style !== 'grid';
    var headSt = { f: 'label', size: headSize, ls: headCaps ? Math.min(1, L.ls || 0.6) : 0, caps: headCaps };
    /* widths: fixed columns fit their widest cell */
    var fixed = 0, flexCols = [];
    function measure() {
      fixed = 0; flexCols = [];
      cols.forEach(function (col) {
        if (col.flex) { flexCols.push(col); return; }
        var mw = Math.max(ctx.width(col.label.a, headSt), col.label.b ? ctx.width(col.label.b, { size: headSize - 0.4 }) : 0);
        rows.forEach(function (r) { var v = r.cells[col.key]; if (v != null && v !== '') mw = Math.max(mw, ctx.width(String(v), { f: r.strong ? 'bold' : 'body', size: size })); });
        col.w = Math.min(col.max || 140, mw + pad * 2);
        fixed += col.w;
      });
    }
    measure();
    /* a narrow column (side-panel designs, many tax columns): tighter type before squeezing columns into each other */
    var tries = 0;
    while (flexCols.length && w - fixed < w * 0.3 && tries++ < 8 && size > 6.2) {
      size = Math.max(6.2, size - 0.35); headSize = Math.max(5.6, headSize - 0.3); pad = Math.max(4, pad - 0.5);
      headSt = { f: 'label', size: headSize, ls: Math.max(0, headSt.ls - 0.25), caps: headCaps };
      measure();
    }
    var flexW = w - fixed;
    if (flexCols.length && flexW < w * 0.3) {
      /* too many numbers: squeeze the fixed columns */
      var k = (w * 0.7) / fixed;
      cols.forEach(function (col) { if (!col.flex) col.w *= k; });
      flexW = w * 0.3;
    }
    flexCols.forEach(function (col) { col.w = flexW / flexCols.length; });
    var xs = [], xx = x0;
    cols.forEach(function (col) { xs.push(xx); xx += col.w; });
    var bilingual = cols.some(function (col) { return col.label.b; });
    var headH = (bilingual ? headSize * 2.6 : headSize * 1.5) + pad * 1.6;
    function drawHead() {
      var y = ctx.y;
      var fill = style === 'fill' ? (c.head || c.accent) : style === 'soft' || style === 'grid' ? c.soft : null;
      var ink = style === 'fill' ? (c.headInk || c.accentInk) : style === 'grid' ? c.ink : (L.color === 'faint' ? c.faint : c.accentText);
      if (fill) ctx.rect(x0, y, w, headH, { fill: fill, r: style === 'soft' && ctx.D.radius ? Math.min(4, ctx.D.radius) : 0 });
      if (style === 'grid') ctx.rect(x0, y, w, headH, { stroke: c.rule, sw: 0.6 });
      cols.forEach(function (col, i) {
        var ax = col.align === 'right' ? xs[i] + col.w - pad : col.align === 'center' ? xs[i] + col.w / 2 : xs[i] + pad;
        var by = y + pad * 0.8 + headSize * 0.95;
        ctx.text(ax, by, col.label.a, Object.assign({ color: ink, align: col.align }, headSt));
        if (col.label.b) ctx.text(ax, by + headSize * 1.25, col.label.b, { size: headSize - 0.4, color: style === 'fill' ? mix(ink, fill, 0.35) : c.faint, align: col.align });
        if (style === 'grid' && i > 0) ctx.vline(xs[i], y, y + headH, c.rule, 0.6);
      });
      if (style === 'rule' || style === 'open') ctx.hline(x0, x1, y + headH, style === 'open' ? c.ink : (ctx.D.thinRules ? c.rule : c.ink), style === 'open' ? 0.5 : 0.8);
      ctx.y = y + headH;
    }
    ctx.ensure(headH + size * 3);
    drawHead();
    var lh = size * 1.36;
    rows.forEach(function (r, ri) {
      var cellLines = cols.map(function (col) {
        var v = r.cells[col.key];
        var main = v == null ? [] : col.flex ? ctx.wrap(String(v), { f: r.strong ? 'bold' : 'body', size: size }, col.w - pad * 2) : [String(v)];
        var sub = r.sub && r.sub[col.key] ? ctx.wrap(String(r.sub[col.key]), { size: size - 1 }, col.w - pad * 2) : [];
        return { main: main, sub: sub };
      });
      var nLines = Math.max.apply(null, cellLines.map(function (cl) { return cl.main.length + cl.sub.length * 0.92; }).concat([1]));
      var rh = nLines * lh + pad * (style === 'open' ? 1.55 : 1.4);
      if (ctx.ensure(rh)) drawHead();
      var y = ctx.y;
      if (style === 'zebra' && ri % 2 === 1) ctx.rect(x0, y, w, rh, { fill: c.soft });
      if (r.fill) ctx.rect(x0, y, w, rh, { fill: r.fill });
      cols.forEach(function (col, i) {
        var cl = cellLines[i];
        var ax = col.align === 'right' ? xs[i] + col.w - pad : col.align === 'center' ? xs[i] + col.w / 2 : xs[i] + pad;
        var ty = y + pad * (style === 'open' ? 0.95 : 0.75) + size * 0.95;
        cl.main.forEach(function (ln, k) { ctx.text(ax, ty + k * lh, ln, { f: r.strong || (col.strong && ln) ? 'bold' : 'body', size: size, color: col.muted ? c.muted : c.ink, align: col.align }); });
        cl.sub.forEach(function (ln, k) { ctx.text(ax, ty + (cl.main.length + k * 0.92) * lh - lh * 0.08, ln, { size: size - 1, color: c.muted, align: col.align }); });
        if (style === 'grid' && i > 0) ctx.vline(xs[i], y, y + rh, c.rule, 0.6);
      });
      if (style === 'grid') { ctx.vline(x0, y, y + rh, c.rule, 0.6); ctx.vline(x1, y, y + rh, c.rule, 0.6); ctx.hline(x0, x1, y + rh, c.rule, 0.6); }
      else if (style === 'rule' || style === 'soft' || style === 'fill') ctx.hline(x0, x1, y + rh, c.rule, 0.5);
      else if (style === 'open') ctx.hline(x0, x1, y + rh, c.rule, 0.35);
      ctx.y = y + rh;
    });
    ctx.y += o.after == null ? 14 : o.after;
    return { xs: xs, cols: cols };
  }

  /* totals: label/value rows on the right. rows: [{ key or label, value, strong, grand, muted }] */
  function totalsBlock(ctx, rows, o) {
    o = o || {};
    var c = ctx.col, D0 = ctx.D, style = o.style || D0.totals || 'stack';
    var w = o.w || Math.min(270, (ctx.x1 - ctx.x0) * 0.5), x1 = ctx.x1, x0 = x1 - w;
    var step = ctx.bs * 1.75;
    var grand = rows.filter(function (r) { return r.grand; })[0];
    var h = rows.length * step + 30;
    ctx.ensure(Math.min(h, 260));
    var y = ctx.y, left = o.left, leftEnd = 0;
    if (left) { ctx.leftY = 0; left(ctx.x0, y, x0 - ctx.x0 - 26); leftEnd = ctx.leftY || 0; }
    rows.forEach(function (r) {
      var lab = r.label != null ? r.label : ctx.Ls(r.key);
      if (r.grand) {
        var gs = ctx.bs + 3.2;
        var gh = gs * 2.2;
        y += style === 'stack' ? 4 : 6;
        /* a full-width band never covers what the left column holds (amount in words, payment details, the code) */
        if (style === 'band' && leftEnd > y) y = leftEnd + 6;
        if (style === 'box' || style === 'band') {
          var fill = style === 'band' ? c.accent : D0.boxFill === 'band' ? c.band : D0.boxFill === 'soft' ? c.soft : c.accent;
          var ink = style === 'band' ? c.accentInk : D0.boxFill === 'soft' ? c.ink : D0.boxFill === 'band' ? c.bandInk : c.accentInk;
          var bx = style === 'band' ? ctx.x0 : x0 - 12;
          var lw0 = ctx.width(lab, { f: 'bold', size: ctx.bs + 0.6 }), vw0 = ctx.width(r.value, { f: 'display', size: gs + 2 });
          var stack = lw0 + vw0 + 40 > x1 - bx;
          var bh0 = stack ? gh + 22 : gh + 8;
          ctx.rect(bx, y, x1 - bx, bh0, { fill: fill, r: D0.radius ? Math.min(8, D0.radius) : 0 });
          if (stack) {
            ctx.text(bx + 12, y + 16, lab, { f: 'bold', size: ctx.bs, color: ink });
            ctx.text(x1 - 12, y + bh0 - 11, r.value, { f: 'display', size: Math.min(gs + 2, gs + 2 * (x1 - bx - 24) / Math.max(1, vw0)), color: ink, align: 'right' });
          } else {
            ctx.text(bx + 12, y + gh * 0.5 + 7, lab, { f: 'bold', size: ctx.bs + 0.6, color: ink });
            ctx.text(x1 - 12, y + gh * 0.5 + 8.5, r.value, { f: 'display', size: gs + 2, color: ink, align: 'right' });
          }
          y += bh0 + 6;
        } else if (style === 'grid') {
          ctx.rect(x0, y - 2, w, gh, { fill: c.soft, stroke: c.rule, sw: 0.6 });
          ctx.text(x0 + 8, y + gh * 0.5 + 2, lab, { f: 'bold', size: ctx.bs + 0.6 });
          ctx.text(x1 - 8, y + gh * 0.5 + 3, r.value, { f: 'bold', size: gs, align: 'right' });
          y += gh + 8;
        } else {
          ctx.hline(x0, x1, y, c.ink, style === 'double' ? 0.6 : 0.9);
          ctx.text(x0, y + gs + 6, lab, { f: 'bold', size: ctx.bs + 0.8, color: c.ink });
          ctx.text(x1, y + gs + 7, r.value, { f: D0.accentTotal ? 'display' : 'bold', size: gs + (D0.accentTotal ? 3 : 0), color: D0.accentTotal ? c.accentText : c.ink, align: 'right' });
          y += gs + 16;
          if (style === 'double') { ctx.hline(x0, x1, y - 2, c.ink, 0.6); ctx.hline(x0, x1, y + 0.6, c.ink, 0.6); y += 8; }
        }
        return;
      }
      var st = { f: r.strong ? 'bold' : 'body', size: ctx.bs, color: r.muted ? c.muted : c.ink };
      var lines = ctx.wrap(lab, { size: ctx.bs }, w * 0.62);
      lines.forEach(function (ln, i) { ctx.text(x0 + (style === 'grid' ? 8 : 0), y + ctx.bs + i * ctx.bs * 1.3, ln, { f: st.f, size: ctx.bs, color: c.muted }); });
      ctx.text(x1 - (style === 'grid' ? 8 : 0), y + ctx.bs, r.value, Object.assign({ align: 'right' }, st));
      y += step + (lines.length - 1) * ctx.bs * 1.3;
      if (style === 'grid') ctx.hline(x0, x1, y - step * 0.32, c.rule, 0.4);
    });
    ctx.y = Math.max(y, o.minY || 0) + 10;
    void grand;
  }

  /* a small titled block (notes, payment, terms) */
  function noteBlock(ctx, key, text, o) {
    o = o || {};
    if (!String(text || '').trim()) return;
    var x0 = o.x0 != null ? o.x0 : ctx.x0, w = o.w || (ctx.x1 - x0);
    var st = { size: o.size || ctx.bs - 0.3, color: o.color || ctx.col.muted };
    var lines = ctx.wrap(text, st, w);
    var lh = st.size * 1.45;
    ctx.ensure(Math.min(18 + lines.length * lh, 120));
    if (key) { ctx.lab(x0, ctx.y + 6, key); ctx.y += 13; }
    var self = ctx;
    lines.forEach(function (ln) {
      if (ctx.y + lh > ctx.bottom()) ctx.newPage();
      if (ln) self.text(x0, ctx.y + st.size * 0.85, ln, st);
      ctx.y += lh;
    });
    ctx.y += o.after == null ? 12 : o.after;
  }

  function signBlock(ctx, o) {
    o = o || {};
    var doc = ctx.doc, s = doc.sign || {}, c = ctx.col;
    var w = o.w || 190, x = o.x != null ? o.x : ctx.x1 - w;
    var h = 82;
    ctx.ensure(h + 10);
    var y = ctx.y;
    var forLine = o.forLine !== false && (doc.country === 'IN' || o.forLine) ? ctx.L('forCompany').a + ' ' + ((doc.seller || {}).name || '') : '';
    if (forLine) { ctx.para(x, y, forLine, { f: 'bold', size: ctx.bs - 0.2, align: o.align || 'left' }, w, 1.3); y += ctx.paraHeight(forLine, { f: 'bold', size: ctx.bs - 0.2 }, w, 1.3) + 4; }
    if (doc.signature) {
      var r = Number(doc.signRatio) || 3, sh = 38, sw = Math.min(w, sh * r);
      if (sw === w) sh = w / r;
      ctx.image(doc.signature, o.align === 'right' ? x + w - sw : x, y, sw, sh);
      y += sh + 2;
    } else y += 34;
    ctx.hline(x, x + w, y, c.ink, 0.5);
    y += 4;
    var label = o.label || (s.title ? s.title : ctx.Ls('signatory'));
    if (s.name) { ctx.text(o.align === 'right' ? x + w : x, y + ctx.bs + 1, s.name, { f: 'bold', size: ctx.bs - 0.2, align: o.align }); y += ctx.bs * 1.4; }
    ctx.text(o.align === 'right' ? x + w : x, y + ctx.bs + 1, label, { size: ctx.bs - 0.6, color: c.muted, align: o.align });
    y += ctx.bs * 1.6;
    ctx.y = Math.max(ctx.y, y) + 8;
  }
  /* blank signature lines side by side: [{ key }, …] */
  function signLines(ctx, keys) {
    var n = keys.length, gap = 28, w = (ctx.x1 - ctx.x0 - gap * (n - 1)) / n;
    ctx.ensure(60);
    var y = ctx.y + 34;
    keys.forEach(function (k, i) {
      var x = ctx.x0 + i * (w + gap);
      ctx.hline(x, x + w, y, ctx.col.ink, 0.5);
      ctx.text(x, y + 11, ctx.Ls(k), { size: ctx.bs - 0.6, color: ctx.col.muted });
      ctx.text(x + w, y + 11, ctx.L('date').a, { size: ctx.bs - 0.6, color: ctx.col.faint, align: 'right' });
    });
    ctx.y = y + 26;
  }

  function footers(ctx) {
    var doc = ctx.doc, s = doc.seller || {}, c = ctx.col, n = ctx.pages.length, D0 = ctx.D;
    var legal = [];
    if (s.office) legal.push('Registered office: ' + s.office);
    if (s.company) legal.push('Company no. ' + s.company);
    if (s.register) legal.push(s.register);
    if (s.director) legal.push((ctx.lang === 'de' ? 'Geschäftsführung: ' : 'Director: ') + s.director);
    if (s.legal || s.capital) legal.push([s.legal, s.capital ? 'capital ' + s.capital : ''].filter(Boolean).join(', '));
    if (s.rcs) legal.push(s.rcs);
    if (s.kvk && doc.kind !== 'letter') { /* already in the ids */ }
    var foot = [doc.footer || '', legal.join('  ·  ')].filter(Boolean).join('\n');
    ctx.pages.forEach(function (pg, i) {
      ctx.page = pg;
      var y = ctx.H - (D0.footBand ? 12 : 30);
      var ink = D0.footBand ? c.bandInk : c.faint;
      var pn = n > 1 ? ctx.L('page').a + ' ' + (i + 1) + ' ' + ctx.L('of').a + ' ' + n : '';
      var x0 = ctx.x0, x1 = ctx.x1;
      if (foot) {
        var lines = ctx.wrap(foot, { size: 6.6 }, x1 - x0 - (pn ? 70 : 0));
        lines.slice(-3).reverse().forEach(function (ln, k) { ctx.text(x0, y - k * 8.6, ln, { size: 6.6, color: ink }); });
      } else if (D0.footBand) ctx.text(x0, y, [s.email, s.phone, s.website].filter(Boolean).join('   ·   '), { size: 7, color: ink });
      if (pn) ctx.text(x1, y, pn + (doc.number ? '  ·  ' + doc.number : ''), { size: 6.8, color: ink, align: 'right' });
    });
  }

  /* =====================================================================
     Bodies per kind
     ===================================================================== */

  function saleBody(ctx, hdr) {
    var doc = ctx.doc, c = ctx.col, k = doc.kind, cc = doc.country, t = D.totals(doc);
    var buyerKey = k === 'quote' || k === 'estimate' ? 'preparedFor' : k === 'receipt' ? 'receivedFrom' : k === 'credit-note' ? 'creditTo' : k === 'purchase-order' ? 'vendor' : 'billTo';
    var blocks = [[buyerKey, doc.buyer, 'buyer']];
    var ship = doc.shipTo || {};
    if (k === 'purchase-order') blocks.push(['deliverTo', ship.name || ship.address ? ship : doc.seller, 'ship']);
    else if (ship.name || ship.address) blocks.push(['shipTo', ship, 'ship']);
    partiesRow(ctx, hdr, blocks);
    if (k === 'credit-note' && doc.reason) noteBlock(ctx, 'reason', doc.reason, { color: c.ink, after: 8 });

    var isIN = cc === 'IN' && t.scheme === 'gst-in' && (k === 'tax-invoice' || k === 'credit-note' || k === 'proforma');
    var taxed = t.scheme !== 'none' && !t.noTax && !(t.reverseCharge && t.scheme === 'rate');
    var showDisc = t.lines.some(function (l) { return l.discount; });
    var showCode = doc.items.some(function (x) { return String(x.code || '').trim(); });
    var multiRate = taxed && t.groups.filter(function (g) { return g.rate || t.groups.length > 1; }).length > 1;
    var showRate = taxed && (isIN || multiRate || k === 'tax-invoice' || t.scheme === 'ca');
    var cols = [];
    var hasNo = isIN || ctx.D.table === 'grid';
    if (hasNo) cols.push({ key: 'no', label: { a: '#', b: null }, align: 'left', max: 26 });
    cols.push({ key: 'desc', label: ctx.L('description'), flex: true });
    if (showCode) cols.push({ key: 'code', label: cc === 'IN' ? { a: 'HSN/SAC', b: null } : ctx.L('sku'), align: 'left', max: 70 });
    cols.push({ key: 'qty', label: ctx.L('qty'), align: 'right', max: 70 });
    cols.push({ key: 'price', label: ctx.L('unitPrice'), align: 'right', max: 90 });
    if (showDisc) cols.push({ key: 'disc', label: ctx.L('discount'), align: 'right', max: 70 });
    if (isIN) {
      cols.push({ key: 'taxable', label: ctx.L('taxable'), align: 'right', max: 90 });
      if (taxed || t.rcTax) {
        if (t.split && t.split.inter) cols.push({ key: 't1', label: { a: 'IGST', b: null }, align: 'right', max: 90 });
        else { cols.push({ key: 't1', label: { a: 'CGST', b: null }, align: 'right', max: 80 }); cols.push({ key: 't2', label: { a: t.split && t.split.ut ? 'UTGST' : 'SGST', b: null }, align: 'right', max: 80 }); }
      }
      cols.push({ key: 'amount', label: ctx.L('amount'), align: 'right', max: 96, strong: true });
    } else {
      if (showRate) cols.push({ key: 'rate', label: t.scheme === 'ca' ? ctx.L('tax') : ctx.L('taxRate'), align: 'right', max: 70 });
      cols.push({ key: 'amount', label: ctx.L('amount'), align: 'right', max: 100 });
    }
    var st = D.styleOf(doc);
    var reducedAny = false;
    var rows = t.lines.map(function (l, i) {
      var it = doc.items[l.index] || {};
      var cells = { no: String(i + 1), desc: (it.reduced && cc === 'JP' ? '※ ' : '') + (it.description || ''), code: it.code || '',
        qty: D.formatQty(l.qty, st) + (it.unit ? ' ' + it.unit : ''), price: ctx.money(l.price, { plain: true }),
        disc: l.discount ? '−' + ctx.money(l.discount, { plain: true }) : '', amount: ctx.money(isIN ? l.taxable + l.tax + (t.reverseCharge ? 0 : 0) : l.net, { plain: true }) };
      if (it.reduced) reducedAny = true;
      if (isIN) {
        cells.taxable = ctx.money(l.taxable, { plain: true });
        var x1 = (l.taxes || [])[0], x2 = (l.taxes || [])[1];
        cells.t1 = x1 ? ctx.money(x1.amount, { plain: true }) : '';
        cells.t2 = x2 ? ctx.money(x2.amount, { plain: true }) : '';
        cells.amount = ctx.money(l.taxable + (t.reverseCharge ? 0 : l.tax), { plain: true });
        var sub = { t1: x1 ? D.formatRate(x1.rate, st) : '', t2: x2 ? D.formatRate(x2.rate, st) : '' };
        return { cells: cells, sub: Object.assign(sub, it.note ? { desc: it.note } : {}) };
      }
      if (showRate) cells.rate = t.scheme === 'ca' ? (l.code === 'gst' ? D.caParts(doc)[0].label : l.code === '0' || l.code === 'exempt' ? 'Exempt' : D.caParts(doc).map(function (p) { return p.label; }).join('+')) : D.formatRate(l.rate, st) + (it.reduced && cc === 'JP' ? '※' : '');
      return { cells: cells, sub: it.note ? { desc: it.note } : null };
    });
    if (t.shippingLine && isIN) {
      var sl = t.shippingLine, s1 = (sl.taxes || [])[0], s2 = (sl.taxes || [])[1];
      rows.push({ cells: { no: String(rows.length + 1), desc: ctx.Ls('shipping'), code: doc.shippingCode || '', qty: '', price: '', taxable: ctx.money(sl.taxable, { plain: true }), t1: s1 ? ctx.money(s1.amount, { plain: true }) : '', t2: s2 ? ctx.money(s2.amount, { plain: true }) : '', amount: ctx.money(sl.taxable + (t.reverseCharge ? 0 : sl.tax), { plain: true }) }, sub: { t1: s1 ? D.formatRate(s1.rate, st) : '', t2: s2 ? D.formatRate(s2.rate, st) : '' } });
    }
    table(ctx, cols, rows);

    /* totals */
    var tr = [];
    tr.push({ key: 'subtotal', value: ctx.money(t.subtotal) });
    if (t.discount) tr.push({ label: ctx.Ls('discount') + (/%$/.test(String(doc.discount).trim()) ? ' (' + String(doc.discount).trim() + ')' : ''), value: '−' + ctx.money(t.discount) });
    if (t.shipping && !isIN) tr.push({ key: 'shipping', value: ctx.money(t.shipping) });
    if (t.scheme !== 'none' && (t.discount || t.shipping || isIN || t.inclusive || multiRate || t.scheme === 'ca')) tr.push({ key: 'taxable', value: ctx.money(t.taxable) });
    if (t.scheme !== 'none' && !t.noTax) {
      var several = t.groups.length > 1 && t.scheme !== 'gst-in';
      t.groups.forEach(function (g) {
        if (t.scheme === 'rate' && t.reverseCharge) return;
        var nm = t.scheme === 'gst-in' ? g.label : t.scheme === 'ca' ? g.label : (ctx.lang && D.LOCAL[ctx.lang] && ctx.labels !== 'en' ? ctx.L('tax').a : ctx.C.tax.label);
        var lab = nm + ' ' + D.formatRate(g.rate, st) + (g.reduced && cc === 'JP' ? ' ※' : '') + (several ? ' · ' + ctx.money(g.base) : '') + (t.inclusive ? ' (incl.)' : '');
        if (t.reverseCharge && t.scheme === 'gst-in') lab += ' · RCM';
        tr.push({ label: lab, value: ctx.money(g.amount), muted: !!(t.reverseCharge && t.scheme === 'gst-in') });
      });
    }
    if (t.scheme === 'rate' && t.reverseCharge) tr.push({ label: (ctx.lang && ctx.labels !== 'en' ? ctx.L('tax').a : ctx.C.tax.label) + ' · ' + ctx.Ls('reverseCharge'), value: ctx.money(0) });
    if (t.roundOff) tr.push({ key: 'roundOff', value: (t.roundOff > 0 ? '+' : '') + ctx.money(t.roundOff) });
    var grandKey = k === 'credit-note' ? 'total' : k === 'receipt' ? 'total' : (k === 'quote' || k === 'estimate' || k === 'purchase-order' || k === 'proforma') ? 'total' : t.paid ? 'total' : 'totalDue';
    tr.push({ label: ctx.Ls(grandKey) + (doc.currency !== ctx.C.cur ? ' (' + doc.currency + ')' : ''), value: ctx.money(t.total), grand: true });
    if (k === 'receipt') tr.push({ key: 'received', value: ctx.money(t.paid), strong: true });
    else if ((k === 'invoice' || k === 'tax-invoice') && t.paid) { tr.push({ key: 'amountPaid', value: '−' + ctx.money(t.paid) }); tr.push({ key: 'balanceDue', value: ctx.money(t.due), strong: true }); }
    if (t.fx) {
      tr.push({ label: ctx.C.tax.label + ' ' + ctx.L('inLocal').a + ' ' + t.fx.currency, value: D.money(t.fx.tax, doc, { currency: t.fx.currency }), muted: true });
      tr.push({ label: ctx.Ls('total') + ' ' + ctx.L('inLocal').a + ' ' + t.fx.currency + ' (1 ' + doc.currency + ' = ' + t.fx.rate + ')', value: D.money(t.fx.total, doc, { currency: t.fx.currency }), muted: true });
    }
    var showWords = doc.words || cc === 'IN';
    var wordsText = showWords ? D.amountWords(k === 'receipt' ? t.paid : t.total, doc.currency, cc === 'IN' ? 'indian' : 'intl') : '';
    var cnText = cc === 'CN' && doc.currency === 'CNY' && ctx.labels !== 'en' && ctx.fonts.cjk !== 'missing' ? '人民币' + D.cnUpper(t.total) : '';
    var leftNotes = function (x, y, w) {
      var yy = y;
      if (wordsText || cnText) {
        ctx.lab(x, yy + 6, 'inWords'); yy += 13;
        if (cnText) yy += ctx.para(x, yy, cnText, { f: 'bold', size: ctx.bs }, w, 1.4);
        if (wordsText) yy += ctx.para(x, yy, wordsText, { f: cnText ? 'body' : 'bold', size: ctx.bs - (cnText ? 0.6 : 0), color: cnText ? c.muted : c.ink }, w, 1.4);
        yy += 10;
      }
      if (pay) { yy += 2; yy += payBlock(ctx, x, yy, Math.min(w, 320), pay, doc.payment); }
      else if (doc.payment) {
        ctx.lab(x, yy + 6, 'payment'); yy += 13;
        yy += ctx.para(x, yy, doc.payment, { size: ctx.bs - 0.3, color: c.muted }, w, 1.45);
      }
      ctx.leftY = yy;
    };
    var pay = LE.docsPay && LE.qr && global.qrcode ? LE.docsPay.payload(doc, t) : null;
    if (doc.payQr && doc.payQr.on && LE.docsPay && LE.docsPay.offered(doc) && !(pay && pay.text)) ctx.warnings.push({ id: 'pay', text: pay && pay.problems.length ? 'Payment code left out: ' + pay.problems[0].text : 'The payment code could not be made on this device.' });
    if (pay && !pay.text) pay = null;
    if (pay) {
      /* keep the whole left column (words, payment text, code) on the page with the totals */
      var lw0 = ctx.x1 - Math.min(270, (ctx.x1 - ctx.x0) * 0.5) - ctx.x0 - 26;
      var est = (wordsText ? 13 + ctx.paraHeight(wordsText, { f: 'bold' }, lw0, 1.4) + 10 : 0) + payHeight(ctx, Math.min(lw0, 320), pay, doc.payment);
      ctx.ensure(Math.min(est + 10, ctx.bottom() - ctx.M.t - 40));
    }
    ctx.leftY = 0;
    var p0t = ctx.page;
    totalsBlock(ctx, tr, { left: leftNotes });
    if (doc.stamp && STAMPS[doc.stamp]) stampMark(ctx, ctx.page === p0t ? ctx.leftY : 0);
    ctx.y = Math.max(ctx.y, ctx.leftY + 12);

    var signDone = false;
    if (isIN && (taxed || t.rcTax) && k !== 'proforma') {
      /* the HSN summary on the left, the signature beside it */
      var sw0 = 170, nr = D.hsnSummary(doc, t).length + 2;
      ctx.ensure(Math.max(110, nr * ctx.bs * 2.2 + 30));
      var y0 = ctx.y, p0 = ctx.page;
      hsnTable(ctx, t, ctx.x1 - sw0 - 28);
      if (ctx.page === p0) { var yh = ctx.y; ctx.y = y0 + 4; signBlock(ctx, { w: sw0, x: ctx.x1 - sw0 }); ctx.y = Math.max(ctx.y, yh); signDone = true; }
    }
    if (cc === 'JP' && t.scheme === 'rate' && t.groups.length) jpSummary(ctx, t, reducedAny);

    /* legal lines */
    var legal = [];
    var ph = function (key) { var p = D.PHRASES[key] || {}; var loc = ctx.lang && p[ctx.lang]; var en = p.en; if (ctx.labels === 'local' && loc) return loc; if (ctx.labels === 'both' && loc) return loc + '  ' + en; return en || loc; };
    if (t.reverseCharge && t.scheme === 'rate') legal.push(cc === 'GB' ? D.PHRASES.rcGB.en : ctx.C.eu ? ph('rcEU') : ph('rc'));
    if (t.reverseCharge && t.scheme === 'gst-in') legal.push('Tax is payable by the recipient under reverse charge (Section 9(3)/9(4) of the CGST Act).');
    if (doc.tax && doc.tax.reason === 'ic') legal.push(ph('ic'));
    if (doc.tax && doc.tax.reason === 'small') legal.push(ph('small'));
    if (doc.tax && doc.tax.reason === 'export') legal.push(cc === 'IN' ? 'Supply meant for export ' + ((doc.seller && doc.seller.lut) ? 'under LUT ' + doc.seller.lut + ' without payment of IGST.' : 'on payment of IGST.') : ph('export'));
    if (doc.tax && doc.tax.reason === 'exempt') legal.push(String(doc.tax.reasonText || 'Exempt supply.'));
    if (k === 'proforma') legal.push(cc === 'IN' ? 'This is a proforma invoice, not a tax invoice. A GST tax invoice will be issued on supply.' : 'This is a proforma invoice, not a tax invoice or a demand for payment.');
    if (k === 'estimate') legal.push('This is an estimate, not a fixed price. The final amount may change.');
    if (ctx.C.notFor && (k === 'invoice' || k === 'receipt' || k === 'proforma')) legal.push(ctx.C.notFor);
    if (cc === 'JP' && reducedAny) legal.push('※ は軽減税率対象 (reduced-rate item)');
    if (t.inclusive && t.scheme !== 'gst-in') legal.push(cc === 'AU' ? 'Total price includes GST.' : 'Prices include ' + ctx.C.tax.label + '.');
    if (legal.length) noteBlock(ctx, null, legal.join('\n'), { size: ctx.bs - 0.8, color: c.ink, after: 10 });
    var needSign = !signDone && !(k === 'quote' || k === 'estimate' || k === 'purchase-order') && (cc === 'IN' || doc.signature || (doc.sign && doc.sign.name));
    greet(ctx);
    tail(ctx, [['termsText', doc.terms_text], ['notes', doc.notes]], needSign);
    if (k === 'quote' || k === 'estimate') signLines(ctx, ['acceptance', 'signature']);
    else if (k === 'purchase-order') signLines(ctx, ['approvedBy', 'signature']);
  }

  /* A rubber-stamp mark (PAID, OVERDUE, DRAFT…): a tilted double frame and the word, in the free space left of the
     totals when there is room, else on its own line. It never sits on other text. */
  var STAMPS = { paid: ['PAID', '#1D7A4B'], received: ['RECEIVED', '#1D7A4B'], overdue: ['OVERDUE', '#B42318'], unpaid: ['UNPAID', '#B54708'],
    draft: ['DRAFT', '#475467'], copy: ['COPY', '#475467'], void: ['VOID', '#B42318'] };
  function stampMark(ctx, leftEnd) {
    var doc = ctx.doc, s = STAMPS[doc.stamp], word = s[0], col = s[1];
    var size = 16, ls = 3.2, sub = doc.stamp === 'paid' || doc.stamp === 'received' ? ctx.date(D.isoOk(doc.stampDate) ? doc.stampDate : D.isoToday()) : doc.number || '';
    var tw = ctx.width(word, { f: 'bold', size: size, ls: ls }), w = Math.max(tw, sub ? ctx.width(sub, { f: 'bold', size: 7, ls: 1 }) : 0) + 34, h = sub ? 46 : 36;
    var totW = Math.min(270, (ctx.x1 - ctx.x0) * 0.5), room = ctx.x1 - totW - 26 - ctx.x0;
    var x, y;
    if (leftEnd && ctx.D.totals !== 'band' && room >= w + 16 && ctx.y - leftEnd >= h + 22) { x = ctx.x0 + 8; y = leftEnd + 10; }
    else { ctx.ensure(h + 18); x = ctx.x0 + 8; y = ctx.y + 4; ctx.y += h + 18; }
    var cx = x + w / 2, cy = y + h / 2, a = -7 * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    function box(inset, r) {
      var hw = w / 2 - inset, hh = h / 2 - inset, pts = [[-hw + r, -hh], [hw - r, -hh], [hw, -hh + r], [hw, hh - r], [hw - r, hh], [-hw + r, hh], [-hw, hh - r], [-hw, -hh + r]];
      var P2 = pts.map(function (p) { return [n2(cx + p[0] * ca - p[1] * sa), n2(cy + p[0] * sa + p[1] * ca)]; });
      return 'M' + P2[0].join(' ') + 'L' + P2[1].join(' ') + 'L' + P2[2].join(' ') + 'L' + P2[3].join(' ') + 'L' + P2[4].join(' ') + 'L' + P2[5].join(' ') + 'L' + P2[6].join(' ') + 'L' + P2[7].join(' ') + 'Z';
    }
    ctx.op({ t: 'path', d: box(0, 5), fill: null, stroke: col, sw: 1.7, stamp: true, box: [x - 4, y - 6, x + w + 4, y + h + 6] });
    ctx.op({ t: 'path', d: box(3.2, 3), fill: null, stroke: col, sw: 0.6, stamp: true, box: [x - 4, y - 6, x + w + 4, y + h + 6] });
    ctx.text(cx, cy + (sub ? -2 : size * 0.35), word, { f: 'bold', size: size, ls: ls, align: 'center', color: col, rot: -7, px: cx, py: cy });
    if (sub) ctx.text(cx, cy + 13, sub, { f: 'bold', size: 7, ls: 1, align: 'center', color: col, rot: -7, px: cx, py: cy });
  }

  /* the optional season's greeting, above the notes */
  function greet(ctx) {
    var g = String(ctx.doc.greetingText || '').trim() || D.greeting(ctx.doc.country, ctx.labels);
    if (!ctx.doc.greeting || !g) return;
    var st = { f: 'display', size: ctx.bs + 3, color: ctx.col.accentText };
    var h = ctx.paraHeight(g, st, ctx.x1 - ctx.x0, 1.3);
    ctx.ensure(h + 10);
    ctx.y += ctx.para(ctx.x0, ctx.y, g, st, ctx.x1 - ctx.x0, 1.3) + 10;
  }

  /* notes and terms on the left, the signature on the right */
  function tail(ctx, blocks, needSign) {
    blocks = blocks.filter(function (b) { return String(b[1] || '').trim(); });
    if (!needSign) { blocks.forEach(function (b) { noteBlock(ctx, b[0], b[1]); }); return; }
    var w = ctx.x1 - ctx.x0, sw = 190, lw = w - sw - 36;
    var est = blocks.reduce(function (a, b) { return a + 14 + ctx.paraHeight(b[1], { size: ctx.bs - 0.3 }, lw, 1.45) + 12; }, 0);
    ctx.ensure(Math.max(100, Math.min(est, 200)));
    var y0 = ctx.y, p0 = ctx.page;
    blocks.forEach(function (b) { noteBlock(ctx, b[0], b[1], { w: lw }); });
    if (ctx.page !== p0) { signBlock(ctx); return; }
    var yl = ctx.y;
    ctx.y = y0;
    signBlock(ctx, { w: sw, x: ctx.x1 - sw });
    ctx.y = Math.max(ctx.y, yl);
  }

  function hsnTable(ctx, t, xEnd) {
    var doc = ctx.doc, st = D.styleOf(doc), rows = D.hsnSummary(doc, t), inter = t.split && t.split.inter;
    var cols = [{ key: 'code', label: { a: 'HSN/SAC', b: null }, flex: true }, { key: 'taxable', label: ctx.L('taxable'), align: 'right', max: 110 }];
    if (inter) { cols.push({ key: 'r1', label: { a: 'IGST rate', b: null }, align: 'right', max: 70 }); cols.push({ key: 'a1', label: { a: 'IGST', b: null }, align: 'right', max: 100 }); }
    else {
      var sg = t.split && t.split.ut ? 'UTGST' : 'SGST';
      cols.push({ key: 'r1', label: { a: 'CGST rate', b: null }, align: 'right', max: 70 }, { key: 'a1', label: { a: 'CGST', b: null }, align: 'right', max: 90 }, { key: 'r2', label: { a: sg + ' rate', b: null }, align: 'right', max: 70 }, { key: 'a2', label: { a: sg, b: null }, align: 'right', max: 90 });
    }
    cols.push({ key: 'tot', label: { a: 'Total tax', b: null }, align: 'right', max: 100 });
    var sg2 = t.split && t.split.ut ? 'UTGST' : 'SGST';
    var body = rows.map(function (r) {
      var cells = { code: r.code, taxable: ctx.money(r.taxable, { plain: true }), tot: ctx.money(r.total, { plain: true }) };
      if (inter) { cells.r1 = D.formatRate(r.rate, st); cells.a1 = ctx.money(r.taxes.IGST || 0, { plain: true }); }
      else { cells.r1 = D.formatRate(r.rate / 2, st); cells.a1 = ctx.money(r.taxes.CGST || 0, { plain: true }); cells.r2 = D.formatRate(r.rate / 2, st); cells.a2 = ctx.money(r.taxes[sg2] || 0, { plain: true }); }
      return { cells: cells };
    });
    var tot = { code: ctx.Ls('total'), taxable: ctx.money(rows.reduce(function (a, r) { return a + r.taxable; }, 0), { plain: true }), tot: ctx.money(rows.reduce(function (a, r) { return a + r.total; }, 0), { plain: true }) };
    if (inter) tot.a1 = ctx.money(rows.reduce(function (a, r) { return a + (r.taxes.IGST || 0); }, 0), { plain: true });
    else { tot.a1 = ctx.money(rows.reduce(function (a, r) { return a + (r.taxes.CGST || 0); }, 0), { plain: true }); tot.a2 = ctx.money(rows.reduce(function (a, r) { return a + (r.taxes[sg2] || 0); }, 0), { plain: true }); }
    body.push({ cells: tot, strong: true });
    ctx.ensure(60);
    ctx.lab(ctx.x0, ctx.y + 6, 'taxSummary'); ctx.y += 12;
    table(ctx, cols, body, { style: ctx.D.table === 'grid' ? 'grid' : 'rule', size: ctx.bs - 1.6, x1: xEnd || ctx.x1, after: 8 });
  }
  function jpSummary(ctx, t, reducedAny) {
    var doc = ctx.doc, st = D.styleOf(doc);
    var cols = [{ key: 'r', label: ctx.L('taxRate'), flex: true }, { key: 'b', label: ctx.L(t.inclusive ? 'total' : 'taxable'), align: 'right', max: 130 }, { key: 'x', label: ctx.L('tax'), align: 'right', max: 120 }];
    var rows = t.groups.map(function (g) {
      return { cells: { r: D.formatRate(g.rate, st) + ' ' + (ctx.labels !== 'en' && ctx.fonts.cjk !== 'missing' ? '対象' : 'taxable') + (g.reduced ? ' ※' : ''), b: ctx.money(t.inclusive ? g.gross : g.base), x: ctx.money(g.amount) } };
    });
    ctx.ensure(50);
    ctx.lab(ctx.x0, ctx.y + 6, 'taxSummary'); ctx.y += 12;
    table(ctx, cols, rows, { x1: ctx.x0 + (ctx.x1 - ctx.x0) * 0.62, size: ctx.bs - 0.4 });
    void reducedAny;
  }

  function deliveryBody(ctx, hdr) {
    var doc = ctx.doc, c = ctx.col, st = D.styleOf(doc), IN = doc.country === 'IN';
    partiesRow(ctx, hdr, [['consignee', doc.buyer, 'buyer']].concat(doc.shipTo && (doc.shipTo.name || doc.shipTo.address) ? [['deliverTo', doc.shipTo, 'ship']] : []));
    var info = [];
    if (doc.ship && doc.ship.carrier) info.push(['carrier', doc.ship.carrier]);
    if (doc.ship && doc.ship.vehicle) info.push(['Vehicle no.', doc.ship.vehicle]);
    if (doc.ship && doc.ship.purpose) info.push(['Purpose', doc.ship.purpose]);
    if (info.length) { ctx.y += metaStrip(ctx, ctx.x0, ctx.y, ctx.x1 - ctx.x0, info) + 14; }
    var showVal = doc.items.some(function (x) { return String(x.price || '').trim(); });
    var cols = [{ key: 'no', label: { a: '#', b: null }, max: 26 }, { key: 'desc', label: ctx.L('description'), flex: true }];
    var showCode = doc.items.some(function (x) { return String(x.code || '').trim(); });
    if (showCode) cols.push({ key: 'code', label: IN ? { a: 'HSN', b: null } : ctx.L('sku'), max: 70 });
    cols.push({ key: 'qty', label: ctx.L('qty'), align: 'right', max: 80 });
    if (showVal) cols.push({ key: 'val', label: IN ? ctx.L('taxable') : ctx.L('amount'), align: 'right', max: 100 });
    var t = D.totals(Object.assign({}, doc, { tax: { off: true } }));
    var rows = t.lines.map(function (l, i) { var it = doc.items[l.index] || {}; return { cells: { no: String(i + 1), desc: it.description || '', code: it.code || '', qty: D.formatQty(l.qty, st) + (it.unit ? ' ' + it.unit : ''), val: showVal ? ctx.money(l.net, { plain: true }) : '' } }; });
    var totQty = t.lines.reduce(function (a, l) { return a + l.qty; }, 0);
    rows.push({ cells: { desc: ctx.Ls('total'), qty: D.formatQty(totQty, st), val: showVal ? ctx.money(t.subtotal) : '' }, strong: true });
    table(ctx, cols, rows);
    greet(ctx);
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
    ctx.ensure(110);
    var y0 = ctx.y, lw = Math.min(210, (ctx.x1 - ctx.x0) * 0.4);
    ctx.hline(ctx.x0, ctx.x0 + lw, y0 + 58, c.ink, 0.5);
    ctx.text(ctx.x0, y0 + 70, ctx.Ls('receivedBy') + ' · ' + ctx.L('name').a + ', ' + ctx.L('date').a, { size: ctx.bs - 0.6, color: c.muted });
    ctx.text(ctx.x0, y0 + 82, 'Received in good condition', { size: ctx.bs - 1, color: c.faint });
    signBlock(ctx, { forLine: IN });
    ctx.y = Math.max(ctx.y, y0 + 96);
  }

  function packingBody(ctx, hdr) {
    var doc = ctx.doc, st = D.styleOf(doc), pt = D.packingTotals(doc);
    partiesRow(ctx, hdr, [['consignee', doc.buyer, 'buyer']].concat(doc.shipTo && (doc.shipTo.name || doc.shipTo.address) ? [['deliverTo', doc.shipTo, 'ship']] : []));
    var sh = doc.ship || {}, info = [];
    ['carrier', 'mode', 'from', 'to', 'incoterms'].forEach(function (k) { if (sh[k]) info.push([k === 'carrier' ? 'carrier' : { mode: 'Mode', from: 'Port of loading', to: 'Port of discharge', incoterms: 'Incoterms' }[k], sh[k]]); });
    if (info.length) ctx.y += metaStrip(ctx, ctx.x0, ctx.y, ctx.x1 - ctx.x0, info) + 14;
    var cols = [{ key: 'marks', label: ctx.L('marks'), max: 80 }, { key: 'desc', label: ctx.L('description'), flex: true }, { key: 'hs', label: ctx.L('hs'), max: 64 },
      { key: 'qty', label: ctx.L('qty'), align: 'right', max: 70 }, { key: 'pk', label: ctx.L('packages'), align: 'right', max: 56 }, { key: 'net', label: ctx.L('netWeight'), align: 'right', max: 60 }, { key: 'gross', label: ctx.L('grossWeight'), align: 'right', max: 62 }, { key: 'dims', label: ctx.L('dims'), align: 'right', max: 80 }];
    var kg = function (v) { return D.formatNumber(Math.round(v / 10), 2, st); };
    var rows = (doc.items || []).map(function (x, i) { var r = pt.rows[i]; return { cells: { marks: x.marks || '', desc: x.description || '', hs: x.hs || '', qty: x.qty || '', pk: String(r.packages), net: kg(r.net), gross: kg(r.gross), dims: x.dims || '' } }; });
    rows.push({ cells: { desc: ctx.Ls('total'), pk: String(pt.packages), net: kg(pt.net), gross: kg(pt.gross), dims: pt.cbm ? D.formatNumber(Math.round(pt.cbm * 1000), 3, st) + ' m³' : '' }, strong: true });
    table(ctx, cols, rows);
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
    signBlock(ctx);
  }

  function statementBody(ctx, hdr) {
    var doc = ctx.doc, c = ctx.col, s = D.statementTotals(doc);
    partiesRow(ctx, hdr, [['customer', doc.buyer, 'buyer']]);
    /* four figures */
    var figs = [['opening', s.opening], ['debit', s.debits], ['credit', s.credits], ['closing', s.closing]];
    var w = ctx.x1 - ctx.x0, cw = (w - 30) / 4, y = ctx.y;
    ctx.ensure(60);
    y = ctx.y;
    figs.forEach(function (f, i) {
      var x = ctx.x0 + i * (cw + 10), last = i === 3;
      ctx.rect(x, y, cw, 50, { fill: last ? c.accent : c.soft, r: ctx.D.radius ? 6 : 0 });
      ctx.text(x + 12, y + 17, ctx.L(f[0]).a, { f: 'label', size: 6.4, caps: true, ls: 0.8, color: last ? c.accentInk : c.muted });
      ctx.text(x + cw - 12, y + 38, ctx.money(f[1]), { f: 'bold', size: ctx.bs + 3, color: last ? c.accentInk : c.ink, align: 'right' });
    });
    ctx.y = y + 68;
    var cols = [{ key: 'date', label: ctx.L('date'), max: 74 }, { key: 'ref', label: ctx.L('reference'), max: 84 }, { key: 'desc', label: ctx.L('description'), flex: true },
      { key: 'debit', label: ctx.L('debit'), align: 'right', max: 96 }, { key: 'credit', label: ctx.L('credit'), align: 'right', max: 96 }, { key: 'bal', label: ctx.L('balance'), align: 'right', max: 100, strong: true }];
    var rows = [{ cells: { date: D.isoOk(doc.periodFrom) ? ctx.date(doc.periodFrom) : '', desc: ctx.Ls('opening'), bal: ctx.money(s.opening, { plain: true }) } }];
    (doc.items || []).forEach(function (x, i) {
      var r = s.rows[i];
      rows.push({ cells: { date: ctx.date(x.date), ref: x.ref || '', desc: x.description || '', debit: r.debit ? ctx.money(r.debit, { plain: true }) : '', credit: r.credit ? ctx.money(r.credit, { plain: true }) : '', bal: ctx.money(r.balance, { plain: true }) } });
    });
    rows.push({ cells: { desc: ctx.Ls('closing'), debit: ctx.money(s.debits, { plain: true }), credit: ctx.money(s.credits, { plain: true }), bal: ctx.money(s.closing, { plain: true }) }, strong: true });
    table(ctx, cols, rows);
    /* ageing */
    var ag = [['current', s.ageing[0]], ['1–30', s.ageing[1]], ['31–60', s.ageing[2]], ['61–90', s.ageing[3]], ['90+', s.ageing[4]]];
    ctx.ensure(50);
    ctx.lab(ctx.x0, ctx.y + 6, 'ageing'); ctx.y += 14;
    var aw = (ctx.x1 - ctx.x0) / 5, ay = ctx.y;
    ctx.hline(ctx.x0, ctx.x1, ay, c.rule, 0.5);
    ag.forEach(function (a, i) {
      var x = ctx.x0 + i * aw;
      ctx.text(x + 4, ay + 14, D.EN[a[0]] ? ctx.L(a[0]).a : a[0] + ' days', { size: ctx.bs - 1, color: c.muted });
      ctx.text(x + aw - 6, ay + 30, ctx.money(a[1]), { f: 'bold', size: ctx.bs, align: 'right' });
      if (i) ctx.vline(x, ay + 4, ay + 36, c.rule, 0.5);
    });
    ctx.hline(ctx.x0, ctx.x1, ay + 40, c.rule, 0.5);
    ctx.y = ay + 56;
    if (doc.payment) noteBlock(ctx, 'payment', doc.payment);
    greet(ctx);
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
  }

  function payslipBody(ctx, hdr) {
    var doc = ctx.doc, c = ctx.col, e = doc.employee || {}, pt = D.payslipTotals(doc);
    var info = [['employee', e.name || ''], ['employeeId', e.id || ''], ['designation', e.title || ''], ['department', e.department || '']].filter(function (r) { return r[1]; });
    var info2 = headMeta(ctx, hdr);
    if (doc.period) info2.push(['payPeriod', /^\d{4}-\d{2}$/.test(doc.period) ? D.monthName(doc.period + '-01', doc.country) : doc.period]);
    if (D.isoOk(doc.payDate)) info2.push(['payDate', ctx.date(doc.payDate)]);
    ['pan', 'uan', 'ni', 'taxCode', 'bank'].forEach(function (k) { if (e[k]) info2.push([{ pan: 'PAN', uan: 'UAN', ni: 'NI number', taxCode: 'Tax code', bank: 'Bank account' }[k], e[k]]); });
    if (e.days) info2.push(['Days paid', e.days]);
    var w = ctx.x1 - ctx.x0;
    ctx.ensure(80);
    var y = ctx.y;
    ctx.rect(ctx.x0, y, w, 8 + Math.ceil(Math.max(info.length, 1) / 4) * 34 + (info2.length ? Math.ceil(info2.length / 4) * 34 : 0), { fill: c.soft, r: ctx.D.radius ? 6 : 0 });
    var yy = y + 10;
    for (var i = 0; i < info.length; i += 4) { metaStrip(ctx, ctx.x0 + 14, yy, w - 28, info.slice(i, i + 4).concat([]).slice(0, 4)); yy += 34; }
    for (var j = 0; j < info2.length; j += 4) { metaStrip(ctx, ctx.x0 + 14, yy, w - 28, info2.slice(j, j + 4)); yy += 34; }
    ctx.y = yy + 14;
    void hdr;
    var nRows = Math.max((doc.earnings || []).length, (doc.deductions || []).length) + 2;
    ctx.ensure(nRows * ctx.bs * 2.4 + 30);
    var half = (w - 24) / 2, startY = ctx.y, ytd = pt.hasYtd;
    function list(x, key, rows, vals, total, totalKey) {
      var cols = [{ key: 'l', label: ctx.L(key), flex: true }, { key: 'a', label: ctx.L('amount'), align: 'right', max: 90 }];
      if (ytd) cols.push({ key: 'y', label: ctx.L('ytd'), align: 'right', max: 90 });
      var body = rows.map(function (r, i) { return { cells: { l: r.label || '', a: ctx.money(vals[i], { plain: true }), y: String(r.ytd || '').trim() ? ctx.money(D.parseAmount(r.ytd, D.decimalsOf(doc), D.styleOf(doc).d) || 0, { plain: true }) : '' } }; });
      body.push({ cells: { l: ctx.Ls(totalKey), a: ctx.money(total, { plain: true }), y: ytd ? ctx.money(totalKey === 'grossPay' ? pt.ytdGross : pt.ytdDeductions, { plain: true }) : '' }, strong: true });
      ctx.y = startY;
      table(ctx, cols, body, { x0: x, x1: x + half });
      return ctx.y;
    }
    var y1 = list(ctx.x0, 'earnings', doc.earnings || [], pt.earnings, pt.gross, 'grossPay');
    var y2 = list(ctx.x0 + half + 24, 'deductions', doc.deductions || [], pt.deductions, pt.totalDeductions, 'totalDeductions');
    ctx.y = Math.max(y1, y2) + 4;
    /* net pay */
    ctx.ensure(70);
    var ny = ctx.y;
    ctx.rect(ctx.x0, ny, w, 52, { fill: c.accent, r: ctx.D.radius ? 8 : 0 });
    ctx.text(ctx.x0 + 16, ny + 22, ctx.Ls('netPay'), { f: 'bold', size: ctx.bs + 2, color: c.accentInk });
    var words = D.amountWords(pt.net, doc.currency, doc.country === 'IN' ? 'indian' : 'intl');
    ctx.text(ctx.x0 + 16, ny + 38, ctx.width(words, { size: ctx.bs - 1 }) < w * 0.6 ? words : '', { size: ctx.bs - 1, color: mix(c.accentInk, c.accent, 0.2) });
    ctx.text(ctx.x1 - 16, ny + 33, ctx.money(pt.net), { f: 'display', size: 20, color: c.accentInk, align: 'right' });
    ctx.y = ny + 70;
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
    noteBlock(ctx, null, 'This payslip was prepared by the employer. Figures are as entered; this tool does not calculate tax or contributions.', { size: ctx.bs - 1.4, color: c.faint });
    if (doc.signature || (doc.sign && doc.sign.name)) signBlock(ctx, { forLine: false });
  }

  /* the number and date, when the header style did not print them */
  function headMeta(ctx, hdr) { return hdr && hdr.meta ? [] : metaRows(ctx).filter(function (r) { return !(hdr && hdr.number && r[0] === 'number'); }).slice(0, 2); }

  function expenseBody(ctx, hdr) {
    var doc = ctx.doc, c = ctx.col, e = doc.employee || {}, et = D.expenseTotals(doc);
    var info = headMeta(ctx, hdr).concat([['employee', e.name || ''], ['department', e.department || ''], ['period', doc.period || ''], ['project', doc.purpose || '']].filter(function (r) { return r[1]; })).slice(0, 5);
    if (info.length) ctx.y += metaStrip(ctx, ctx.x0, ctx.y, ctx.x1 - ctx.x0, info) + 14;
    var cols = [{ key: 'date', label: ctx.L('date'), max: 74 }, { key: 'cat', label: ctx.L('category'), max: 100 }, { key: 'desc', label: ctx.L('description'), flex: true }, { key: 'amt', label: ctx.L('amount'), align: 'right', max: 100 }];
    var rows = (doc.items || []).map(function (x, i) { return { cells: { date: ctx.date(x.date), cat: x.category || '', desc: x.description || '', amt: ctx.money(et.values[i], { plain: true }) } }; });
    table(ctx, cols, rows);
    var tr = et.categories.map(function (k) { return { label: k.name, value: ctx.money(k.amount), muted: true }; });
    tr.push({ key: 'total', value: ctx.money(et.total), strong: true });
    if (et.advance) tr.push({ key: 'advance', value: '−' + ctx.money(et.advance) });
    tr.push({ key: 'reimburse', value: ctx.money(et.due), grand: true });
    totalsBlock(ctx, tr);
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
    signLines(ctx, ['submittedBy', 'approvedBy']);
    void c;
  }

  function timeBody(ctx, hdr) {
    var doc = ctx.doc, e = doc.employee || {}, tt = D.timeTotals(doc), st = D.styleOf(doc);
    var info = headMeta(ctx, hdr).concat([['worker', e.name || ''], ['client', (doc.buyer || {}).name || ''], ['period', doc.period || ''], ['project', doc.purpose || '']].filter(function (r) { return r[1]; })).slice(0, 5);
    if (info.length) ctx.y += metaStrip(ctx, ctx.x0, ctx.y, ctx.x1 - ctx.x0, info) + 14;
    var cols = [{ key: 'date', label: ctx.L('date'), max: 74 }, { key: 'task', label: ctx.L('project'), flex: true }, { key: 'h', label: ctx.L('hours'), align: 'right', max: 60 }];
    if (tt.billable) { cols.push({ key: 'r', label: ctx.L('rate'), align: 'right', max: 80 }); cols.push({ key: 'a', label: ctx.L('amount'), align: 'right', max: 96 }); }
    var hrs = function (v) { return D.formatNumber(v, 2, st); };
    var rows = (doc.items || []).map(function (x, i) { var r = tt.rows[i]; return { cells: { date: ctx.date(x.date), task: x.project || '', h: hrs(r.hours), r: r.rate ? ctx.money(r.rate, { plain: true }) : '', a: r.rate ? ctx.money(r.amount, { plain: true }) : '' } }; });
    table(ctx, cols, rows);
    var tr = [{ key: 'totalHours', value: hrs(tt.hours) }];
    if (tt.billable) tr.push({ key: 'total', value: ctx.money(tt.amount), grand: true });
    totalsBlock(ctx, tr);
    if (doc.notes) noteBlock(ctx, 'notes', doc.notes);
    signLines(ctx, ['submittedBy', 'approvedBy']);
  }

  /* Rent receipts: one per month, each on its own page (an HRA claim wants one receipt a month) */
  function rentPages(ctx) {
    var doc = ctx.doc, r = doc.rent || {}, c = ctx.col;
    /* period 'quarterly': one receipt per three months (amount × 3); payDay: each receipt is dated that day of its last month */
    var per = r.period === 'quarterly' ? 3 : 1;
    var n = Math.max(1, Math.min(12, parseInt(r.months, 10) || 1));
    if (per === 3) n = Math.max(1, Math.ceil(n / 3));
    var start = /^\d{4}-\d{2}$/.test(r.from || '') ? r.from : D.isoToday().slice(0, 7);
    var amt = D.parseAmount(r.amount, 2, '.'); if (isNaN(amt)) amt = 0;
    amt *= per;
    var payDay = Math.max(0, Math.min(28, parseInt(r.payDay, 10) || 0));
    var isoAt = function (k, day) { var y0 = Number(start.slice(0, 4)), m0 = Number(start.slice(5, 7)) - 1 + k; return (y0 + Math.floor(m0 / 12)) + '-' + ('0' + (m0 % 12 + 1)).slice(-2) + '-' + ('0' + (day || 1)).slice(-2); };
    for (var i = 0; i < n; i++) {
      var iso = isoAt(i * per);
      if (i > 0) ctx.newPage();
      (HEADERS[ctx.D.header] || HEADERS.letter)(ctx);
      var month = D.monthName(iso, 'IN');
      if (per === 3) month = D.monthName(iso, 'IN') + ' – ' + D.monthName(isoAt(i * 3 + 2), 'IN');
      var no = doc.number ? (n > 1 ? doc.number + '/' + (i + 1) : doc.number) : '';
      var w = ctx.x1 - ctx.x0, y = ctx.y;
      ctx.rect(ctx.x0, y, w, 64, { fill: c.soft, r: ctx.D.radius ? 8 : 0 });
      ctx.text(ctx.x0 + 18, y + 24, 'Rent for ' + month, { f: 'bold', size: ctx.bs + 3 });
      if (no) ctx.text(ctx.x0 + 18, y + 42, 'Receipt ' + no, { size: ctx.bs - 0.4, color: c.muted });
      ctx.text(ctx.x1 - 18, y + 40, ctx.money(amt), { f: 'display', size: 22, color: c.accentText, align: 'right' });
      ctx.y = y + 86;
      var body = 'Received with thanks from ' + (r.tenant || '__________') + ' the sum of ' + ctx.money(amt) + ' (' + D.amountWords(amt, 'INR', 'indian') + ') by ' + (r.mode || 'cash') +
        ' towards the rent of the residential property at ' + (r.property || '__________') + (per === 3 ? ' for the quarter ' : ' for the month of ') + month + '.';
      ctx.y += ctx.para(ctx.x0, ctx.y, body, { size: ctx.bs + 1.6, color: c.ink }, w, 1.7) + 18;
      var dated = payDay ? isoAt(i * per + per - 1, payDay) : (D.isoOk(doc.date) ? doc.date : D.isoToday());
      var facts = [['tenant', r.tenant || ''], ['landlord', r.landlord || (doc.seller || {}).name || ''], ['Landlord PAN', r.landlordPan || '—'], ['date', ctx.date(dated)]];
      ctx.y += metaStrip(ctx, ctx.x0, ctx.y, w, facts) + 24;
      var sy = ctx.y;
      /* a ruled box where the person sticks a real revenue stamp (it is not drawn): a receipt for more than ₹5,000 paid in cash
         (Indian Stamp Act, Schedule I, Article 53); a mode that is not given counts as cash */
      if (amt > 500000 && (!r.mode || /cash/i.test(r.mode))) {
        ctx.rect(ctx.x0, sy, 78, 78, { stroke: c.rule, sw: 0.6 });
        ctx.para(ctx.x0 + 6, sy + 24, 'Affix revenue stamp (cash over ₹5,000)', { size: 6.2, color: c.faint, align: 'center' }, 66, 1.3);
      }
      ctx.y = sy;
      signBlock(ctx, { forLine: false, label: 'Landlord’s signature' });
      ctx.y = Math.max(ctx.y, sy + 90);
      noteBlock(ctx, null, 'For an HRA claim keep one receipt per month. The landlord’s PAN is needed when the rent is more than ₹1,00,000 a year.', { size: ctx.bs - 1.2, color: c.faint });
    }
  }

  function letterBody(ctx, hdr) {
    var doc = ctx.doc, L = doc.letter || {}, c = ctx.col, w = ctx.x1 - ctx.x0;
    var y = ctx.y;
    var refs = [];
    if (doc.number) refs.push(ctx.Ls('ourRef') + ': ' + doc.number);
    if (L.yourRef) refs.push(ctx.Ls('yourRef') + ': ' + L.yourRef);
    ctx.text(ctx.x1, y + 8, ctx.date(D.isoOk(doc.date) ? doc.date : D.isoToday()), { align: 'right', color: c.muted });
    refs.forEach(function (r, i) { ctx.text(ctx.x1, y + 22 + i * 12, r, { align: 'right', size: ctx.bs - 0.6, color: c.faint }); });
    var b = doc.buyer || {};
    var yy = y;
    if (b.name) yy += ctx.para(ctx.x0, yy, b.name, { f: 'bold' }, w * 0.55, 1.4);
    String(b.contact || '').split('\n').concat(String(b.address || '').split(/\r?\n/)).forEach(function (l) { if (l.trim()) yy += ctx.para(ctx.x0, yy, l.trim(), { color: c.muted }, w * 0.55, 1.45); });
    ctx.y = Math.max(yy, y + 22 + refs.length * 12) + 26;
    if (L.subject) { ctx.y += ctx.para(ctx.x0, ctx.y, L.subject, { f: 'bold', size: ctx.bs + 1.4 }, w, 1.35) + 12; }
    var st = { size: ctx.bs + 1.2, color: c.ink };
    if (L.salutation) { ctx.y += ctx.para(ctx.x0, ctx.y, L.salutation + (/[,:]$/.test(L.salutation) ? '' : ','), st, w, 1.6) + 6; }
    String(L.body || '').split(/\n\s*\n/).forEach(function (p) { noteBlock(ctx, null, p.replace(/\n/g, ' '), { size: st.size, color: c.ink, after: 8 }); });
    ctx.y += 6;
    greet(ctx);
    if (L.closing) ctx.y += ctx.para(ctx.x0, ctx.y, L.closing + (/[,]$/.test(L.closing) ? '' : ','), st, w, 1.6);
    signBlock(ctx, { x: ctx.x0, forLine: false, w: 200 });
    if (L.enclosures) noteBlock(ctx, 'enclosures', L.enclosures);
    void hdr;
  }

  /* =====================================================================
     Layout entry: doc → { pages, warnings, fonts }
     ===================================================================== */

  function docText(doc) {
    var lang = (D.COUNTRIES[doc.country] || {}).lang;
    var parts = [JSON.stringify(Object.assign({}, doc, { logo: '', signature: '' }))];
    parts.push(Object.keys(D.EN).map(function (k) { return D.EN[k]; }).join(' '));
    if (lang && doc.labels !== 'en') { parts.push(Object.keys(D.LOCAL[lang] || {}).map(function (k) { return D.LOCAL[lang][k]; }).join(' ')); parts.push(Object.keys(D.LOCAL_TITLES[lang] || {}).map(function (k) { return D.LOCAL_TITLES[lang][k]; }).join(' ')); var ph = D.PHRASES; Object.keys(ph).forEach(function (k) { if (ph[k][lang]) parts.push(ph[k][lang]); }); }
    parts.push('0123456789.,-−+%()/:#·–—×※₹€£¥$ m³ Page of Tax Invoice Total SAMPLE PAID RECEIVED OVERDUE UNPAID DRAFT COPY VOID SCAN TO PAY');
    if (doc.country === 'CN') parts.push('人民币零壹贰叁肆伍陆柒捌玖拾佰仟万亿元角分整负');
    if (doc.country === 'JP') parts.push('御中様対象軽減税率');
    if (doc.greeting) parts.push(D.greeting(doc.country, 'both'));
    if (doc.payQr && doc.payQr.on && LE.docsPay) { var pt = LE.docsPay.texts(LE.docsPay.methodFor(doc) || 'upi', lang, 'both'); parts.push(pt.title + pt.sub + pt.idLabel + 'Pay by bank transfer Scan with Pix copia e cola'); }
    return parts.join(' ');
  }

  /* payment codes (le-docs-pay.js, le-qr.js and the encoder) load only for a document that shows one */
  function payReady(doc) {
    if (!doc || !doc.payQr || !doc.payQr.on) return Promise.resolve();
    return (LE.docsPay ? Promise.resolve() : lazy('assets/js/le-docs-pay.js')).then(function () {
      if (!LE.docsPay.offered(doc)) return null;
      return LE.docsPay.ready(lazy);
    }).catch(function () {});
  }
  /* The "pay by" block: the code (vector, quiet zone of 4 modules on white) beside the title, amount, id and hint.
     Returns the height used. Narrow columns stack the text under the code. */
  /* the payment details and the code share one block: the code on the left, beside it the "Pay by …" title, the
     person's payment text, the account id (when the text does not already show it) and "Scan with …". The amount
     is not repeated: the total due sits right beside it. */
  var PAY_S = 70;
  function qrTab(ctx) { return ctx.D.qr === 'tab' && LE.docsDesigns ? 15 : 0; }
  function payLines(p, payment) {
    var idPlain = String(p.id).replace(/\s+/g, '').toLowerCase(), txt = String(payment || '').trim();
    var lines = txt ? [txt] : [];
    if (!txt || txt.replace(/\s+/g, '').toLowerCase().indexOf(idPlain) < 0) lines.push(p.idLabel + ': ' + p.id);
    return lines.join('\n');
  }
  function payBlock(ctx, x, y, w, p, payment) {
    var c = ctx.col, S = PAY_S, gap = 12, ink = contrast(c.ink, '#FFFFFF') >= 9 ? c.ink : '#111111';
    var stack = w < S + gap + 110;
    var qr, tabH = qrTab(ctx);
    try { qr = LE.docsPay.qrPath(p.text, x + 3, y + 3, S - 6); } catch (e) { ctx.warnings.push({ id: 'pay', text: 'The payment code could not be drawn: ' + ((e && e.message) || e) }); return 0; }
    /* the design's sticker treatment (ring, corners, tab, plate) sits around the code's own white tile */
    if (ctx.D.qr && LE.docsDesigns && LE.docsDesigns.qrFrame) { var was = ctx._deco; ctx._deco = true; try { LE.docsDesigns.qrFrame(ctx, x, y, S, ctx.D.qr, p); } catch (e) {} ctx._deco = was; }
    ctx.rect(x, y, S, S, { fill: '#FFFFFF', stroke: c.rule, sw: 0.5, r: ctx.D.radius ? Math.min(4, ctx.D.radius) : 0 });
    ctx.op({ t: 'path', d: qr.d, fill: ink, pay: true });
    var tx = stack ? x : x + S + gap, tw = stack ? w : w - S - gap, ty = stack ? y + S + 10 + tabH : y;
    ctx.lab(tx, ty + 6, { a: p.title, b: p.title2 && tw > 170 ? p.title2 : null });
    ty += 13;
    ty += ctx.para(tx, ty, payLines(p, payment), { size: ctx.bs - 0.5, color: c.muted }, tw, 1.4);
    ty += ctx.para(tx, ty + 2, p.sub, { f: 'bold', size: ctx.bs - 1, color: c.ink }, tw, 1.35) + 2;
    var h = Math.max(stack ? 0 : S + tabH, ty - y);
    if (p.method === 'pix') {
      var cy = y + h + 6;
      ctx.text(x, cy + 6, 'Pix copia e cola', { f: 'label', size: 6.2, color: c.faint });
      h = cy + 9 - y + ctx.para(x, cy + 9, p.text, { size: 5.6, color: c.muted }, w, 1.3);
    }
    return h;
  }
  function payHeight(ctx, w, p, payment) {
    var S = PAY_S, stack = w < S + 12 + 110, tw = stack ? w : w - S - 12, tabH = qrTab(ctx);
    var th = 13 + ctx.paraHeight(payLines(p, payment), { size: ctx.bs - 0.5 }, tw, 1.4) + ctx.paraHeight(p.sub, { f: 'bold', size: ctx.bs - 1 }, tw, 1.35) + 4;
    var h = stack ? S + 10 + tabH + th : Math.max(S + tabH, th);
    if (p.method === 'pix') h += 15 + ctx.paraHeight(p.text, { size: 5.6 }, w, 1.3);
    return h;
  }

  function design(id) { return BY_ID[id] || BY_ID.aurum; }
  /* The premium designs (shapes, icons, photos, gradient bands) live in le-docs-designs.js, loaded once on demand. */
  var desJob = null;
  function designsReady() {
    if (LE.docsDesigns) return Promise.resolve(LE.docsDesigns);
    if (!desJob) desJob = lazy('assets/js/le-docs-designs.js').then(function () { return LE.docsDesigns || null; }, function () { desJob = null; return null; });
    return desJob;
  }
  /* le-docs-designs.js adds its designs here: [{ id, name, group, … }]; existing ids are upgraded in place */
  function addDesigns(list) {
    (list || []).forEach(function (x) {
      if (!x || !x.id) return;
      if (BY_ID[x.id]) { Object.assign(BY_ID[x.id], x); return; }
      DESIGNS.push(x); BY_ID[x.id] = x;
      if (GROUPS.indexOf(x.group) < 0) GROUPS.push(x.group);
    });
  }

  function layout(doc, opts) {
    opts = opts || {};
    doc = D.sanitize(doc);
    var des = design(opts.design || doc.design), media = {};
    return Promise.all([Promise.resolve(LE.fonts && LE.fonts.ready ? LE.fonts.ready() : null).catch(function () {}), payReady(doc), designsReady()]).then(function () {
      des = design(opts.design || doc.design);
      /* header photos, textures and gradient bands are prepared as small JPEGs before the layout (le-docs-designs.js) */
      var X = LE.docsDesigns;
      return Promise.resolve(X && X.prepare && opts.media !== false ? X.prepare(des, doc) : null).catch(function () { return null; });
    }).then(function (m) {
      media = m || {};
      return prepareFonts(des, doc, docText(doc));
    }).then(function (fonts) {
      var ctx = new Ctx(doc, des, fonts, opts);
      ctx.media = media;
      if (fonts.cjk === 'missing') ctx.warnings.push({ id: 'cjk', text: (ctx.lang === 'ja' ? 'Japanese' : 'Chinese') + ' text needs a font that is not on this copy of JustEdit, so labels are in English and other ' + (ctx.lang === 'ja' ? 'Japanese' : 'Chinese') + ' text may not show.' });
      if (fonts.std) ctx.warnings.push({ id: 'fonts', text: 'The design’s fonts did not load, so a standard font is used.' });
      ctx.newPage();
      var K = D.KINDS[doc.kind] || D.KINDS.invoice;
      if (doc.kind === 'rent-receipt') rentPages(ctx);
      else {
        var hdr = (HEADERS[des.header] || HEADERS.letter)(ctx);
        if (K.items === 'sale') saleBody(ctx, hdr);
        else if (K.items === 'delivery') deliveryBody(ctx, hdr);
        else if (K.items === 'packing') packingBody(ctx, hdr);
        else if (K.items === 'statement') statementBody(ctx, hdr);
        else if (K.items === 'payslip') payslipBody(ctx, hdr);
        else if (K.items === 'expense') expenseBody(ctx, hdr);
        else if (K.items === 'time') timeBody(ctx, hdr);
        else letterBody(ctx, hdr);
      }
      /* India's delivery challan: three copies */
      if (doc.kind === 'delivery-note' && doc.country === 'IN' && doc.copies !== false && ctx.pages.length <= 2 && !opts.single) {
        var base = ctx.pages.slice();
        ['Original for consignee', 'Duplicate for transporter', 'Triplicate for consignor'].forEach(function (lab, i) {
          var set = i === 0 ? base : base.map(function (p) { return { w: p.w, h: p.h, ops: p.ops.slice() }; });
          set.forEach(function (p) { p.copy = lab; });
          if (i) set.forEach(function (p) { ctx.pages.push(p); });
        });
        ctx.pages.forEach(function (p) { ctx.page = p; ctx.text(ctx.x1, 16, p.copy.toUpperCase(), { f: 'label', size: 6.4, ls: 1.2, color: ctx.col.faint, align: 'right' }); });
      }
      footers(ctx);
      return { pages: ctx.pages, warnings: ctx.warnings, fonts: fonts, W: ctx.W, H: ctx.H, design: des.id, doc: doc };
    });
  }

  /* =====================================================================
     Painters
     ===================================================================== */

  function svgNum(n) { return Math.round(n * 100) / 100; }
  function rrPath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    return 'M' + svgNum(x + r) + ' ' + svgNum(y) + 'H' + svgNum(x + w - r) + 'Q' + svgNum(x + w) + ' ' + svgNum(y) + ' ' + svgNum(x + w) + ' ' + svgNum(y + r) +
      'V' + svgNum(y + h - r) + 'Q' + svgNum(x + w) + ' ' + svgNum(y + h) + ' ' + svgNum(x + w - r) + ' ' + svgNum(y + h) + 'H' + svgNum(x + r) +
      'Q' + svgNum(x) + ' ' + svgNum(y + h) + ' ' + svgNum(x) + ' ' + svgNum(y + h - r) + 'V' + svgNum(y + r) + 'Q' + svgNum(x) + ' ' + svgNum(y) + ' ' + svgNum(x + r) + ' ' + svgNum(y) + 'Z';
  }
  /* one page → SVG markup (the preview and the gallery thumbnails) */
  function toSVG(page, o) {
    o = o || {};
    var out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgNum(page.w) + ' ' + svgNum(page.h) + '" width="' + svgNum(o.width || page.w) + '" height="' + svgNum((o.width || page.w) * page.h / page.w) + '" role="img" aria-label="' + esc(o.label || 'Document preview') + '" style="font-kerning:none;font-optical-sizing:none;font-variant-ligatures:common-ligatures;text-rendering:geometricPrecision">'];
    out.push('<rect width="100%" height="100%" fill="#FFFFFF"/>');
    page.ops.forEach(function (op) {
      var al = op.alpha != null && op.alpha < 1 ? ' opacity="' + svgNum(op.alpha) + '"' : '';
      if (op.t === 'rect') {
        var a = (op.fill ? 'fill="' + op.fill + '"' : 'fill="none"') + al;
        if (op.stroke) a += ' stroke="' + op.stroke + '" stroke-width="' + op.sw + '"';
        if (op.r) out.push('<path d="' + rrPath(op.x, op.y, op.w, op.h, op.r) + '" ' + a + '/>');
        else out.push('<rect x="' + svgNum(op.x) + '" y="' + svgNum(op.y) + '" width="' + svgNum(op.w) + '" height="' + svgNum(op.h) + '" ' + a + '/>');
      } else if (op.t === 'line') {
        out.push('<line x1="' + svgNum(op.x1) + '" y1="' + svgNum(op.y1) + '" x2="' + svgNum(op.x2) + '" y2="' + svgNum(op.y2) + '" stroke="' + op.color + '" stroke-width="' + op.w + '"' + (op.dash ? ' stroke-dasharray="' + op.dash.join(' ') + '"' : '') + '/>');
      } else if (op.t === 'circle') {
        out.push('<circle cx="' + svgNum(op.cx) + '" cy="' + svgNum(op.cy) + '" r="' + svgNum(op.r) + '" ' + (op.fill ? 'fill="' + op.fill + '"' : 'fill="none"') + (op.stroke ? ' stroke="' + op.stroke + '" stroke-width="' + op.sw + '"' : '') + al + '/>');
      } else if (op.t === 'path') {
        out.push('<path d="' + op.d + '" ' + (op.fill ? 'fill="' + op.fill + '"' : 'fill="none"') + (op.stroke ? ' stroke="' + op.stroke + '" stroke-width="' + op.sw + '" stroke-linecap="round" stroke-linejoin="round"' : '') + al + '/>');
      } else if (op.t === 'diamond') {
        out.push('<path d="M' + svgNum(op.cx) + ' ' + svgNum(op.cy - op.r) + 'L' + svgNum(op.cx + op.r) + ' ' + svgNum(op.cy) + 'L' + svgNum(op.cx) + ' ' + svgNum(op.cy + op.r) + 'L' + svgNum(op.cx - op.r) + ' ' + svgNum(op.cy) + 'Z" fill="' + op.fill + '"/>');
      } else if (op.t === 'text') {
        var f = op.face || {};
        var fam = f.css || ("'" + f.family + "'");
        out.push('<text x="' + svgNum(op.x) + '" y="' + svgNum(op.y) + '" font-family="' + esc(fam) + '" font-weight="' + (f.weight || 400) + '" font-size="' + svgNum(op.size) + '" fill="' + op.color + '"' + (op.ls ? ' letter-spacing="' + svgNum(op.ls) + '"' : '') + (op.rot ? ' transform="rotate(' + svgNum(op.rot) + ' ' + svgNum(op.x) + ' ' + svgNum(op.y) + ')"' : '') + al + ' xml:space="preserve">' + esc(op.s) + '</text>');
      } else if (op.t === 'img') {
        out.push('<image href="' + esc(op.preview || op.src) + '" x="' + svgNum(op.x) + '" y="' + svgNum(op.y) + '" width="' + svgNum(op.w) + '" height="' + svgNum(op.h) + '" preserveAspectRatio="' + (op.fit === 'fill' ? 'none' : 'xMidYMid meet') + '"' + al + '/>');
      }
    });
    out.push('</svg>');
    return out.join('');
  }
  /* the faces a layout uses, for the browser (so the SVG draws with the same fonts) */
  function webFonts(res) {
    if (!LE.fonts || !LE.fonts.load) return Promise.resolve();
    var want = {};
    res.pages.forEach(function (p) { p.ops.forEach(function (op) { if (op.t === 'text' && op.face && !op.face.std) { var k = op.face.family; (want[k] = want[k] || { w: {}, t: '' }); want[k].w[op.face.weight] = 1; if (want[k].t.length < 6000) want[k].t += op.s; } }); });
    return Promise.all(Object.keys(want).map(function (fam) {
      return Promise.resolve(LE.fonts.load(fam, { weights: Object.keys(want[fam].w).map(Number), text: want[fam].t })).catch(function () {});
    }));
  }

  function hexRgb(L, c) { var v = rgb(c); return L.rgb(v[0], v[1], v[2]); }
  function dataBytes(src) {
    var m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(src || '');
    if (!m) return null;
    var bin = atob(m[2]), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return { type: m[1], bytes: u };
  }
  /* layout → PDF bytes (vector text in embedded subset fonts) */
  function toPDF(res, meta) {
    meta = meta || {};
    return lazy('assets/vendor/pdf-lib.min.js').then(function () {
      var L = global.PDFLib;
      return L.PDFDocument.create().then(function (pdf) {
        if (global.fontkit) pdf.registerFontkit(global.fontkit);
        var fonts = new Map(), images = new Map(), jobs = [];
        res.pages.forEach(function (p) {
          p.ops.forEach(function (op) {
            if (op.t === 'text' && op.face && !fonts.has(op.face)) {
              var f = op.face;
              fonts.set(f, null);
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
            var page = pdf.addPage([p.w, p.h]), H = p.h;
            p.ops.forEach(function (op) {
              var al = op.alpha != null && op.alpha < 1 ? op.alpha : null;
              if (op.t === 'rect') {
                if (op.r) {
                  var o = { x: 0, y: H, borderWidth: op.stroke ? op.sw : 0 };
                  if (op.fill) o.color = hexRgb(L, op.fill);
                  if (op.stroke) o.borderColor = hexRgb(L, op.stroke);
                  if (al != null) { o.opacity = al; o.borderOpacity = al; }
                  page.drawSvgPath(rrPath(op.x, op.y, op.w, op.h, op.r), o);
                } else {
                  var ro = { x: op.x, y: H - op.y - op.h, width: op.w, height: op.h };
                  if (op.fill) ro.color = hexRgb(L, op.fill);
                  if (op.stroke) { ro.borderColor = hexRgb(L, op.stroke); ro.borderWidth = op.sw; }
                  if (al != null) { ro.opacity = al; ro.borderOpacity = al; }
                  page.drawRectangle(ro);
                }
              } else if (op.t === 'line') {
                var lo = { start: { x: op.x1, y: H - op.y1 }, end: { x: op.x2, y: H - op.y2 }, thickness: op.w, color: hexRgb(L, op.color) };
                if (op.dash) lo.dashArray = op.dash;
                page.drawLine(lo);
              } else if (op.t === 'circle') {
                var co = { x: op.cx, y: H - op.cy, xScale: op.r, yScale: op.r };
                if (op.fill) co.color = hexRgb(L, op.fill);
                if (op.stroke) { co.borderColor = hexRgb(L, op.stroke); co.borderWidth = op.sw; }
                if (al != null) { co.opacity = al; co.borderOpacity = al; }
                page.drawEllipse(co);
              } else if (op.t === 'path') {
                var po = { x: 0, y: H, borderWidth: op.stroke ? op.sw : 0 };
                if (op.fill) po.color = hexRgb(L, op.fill);
                if (op.stroke) { po.borderColor = hexRgb(L, op.stroke); po.borderLineCap = L.LineCapStyle ? L.LineCapStyle.Round : undefined; }
                if (al != null) { po.opacity = al; po.borderOpacity = al; }
                page.drawSvgPath(op.d, po);
              } else if (op.t === 'diamond') {
                page.drawSvgPath('M' + op.cx + ' ' + (op.cy - op.r) + 'L' + (op.cx + op.r) + ' ' + op.cy + 'L' + op.cx + ' ' + (op.cy + op.r) + 'L' + (op.cx - op.r) + ' ' + op.cy + 'Z', { x: 0, y: H, color: hexRgb(L, op.fill), borderWidth: 0 });
              } else if (op.t === 'text') {
                var ef = fonts.get(op.face);
                if (!ef) return;
                if (op.ls) page.pushOperators(L.setCharacterSpacing(op.ls));
                var to = { x: op.x, y: H - op.y, size: op.size, font: ef, color: hexRgb(L, op.color) };
                if (op.rot) to.rotate = L.degrees(-op.rot);
                if (al != null) to.opacity = al;
                try { page.drawText(op.s, to); }
                catch (e) { try { to.font = ef; page.drawText(op.s.replace(/[^\x20-\x7E]/g, '?'), to); } catch (e2) {} }
                if (op.ls) page.pushOperators(L.setCharacterSpacing(0));
              } else if (op.t === 'img') {
                var im = images.get(op.src);
                if (!im) return;
                /* keep the aspect ratio inside the box */
                var r = im.width / im.height, w = op.w, h = op.h;
                if (op.fit !== 'fill') { if (w / h > r) w = h * r; else h = w / r; }
                var io = { x: op.x + (op.w - w) / 2, y: H - op.y - op.h + (op.h - h) / 2, width: w, height: h };
                if (al != null) io.opacity = al;
                page.drawImage(im, io);
              }
            });
          });
          var doc = res.doc || {};
          var t = D.title(doc.kind, doc.country, 'en').a;
          try {
            pdf.setTitle((t + ' ' + (doc.number || '')).trim(), { showInWindowTitleBar: true });
            pdf.setAuthor(String((doc.seller && doc.seller.name) || ''));
            pdf.setSubject(t + (doc.buyer && doc.buyer.name ? ' for ' + doc.buyer.name : ''));
            pdf.setKeywords([t, doc.country, doc.currency].filter(Boolean));
            pdf.setCreator('JustEdit'); pdf.setProducer('JustEdit documents (pdf-lib)');
            pdf.setCreationDate(new Date()); pdf.setModificationDate(new Date());
            pdf.setLanguage((D.COUNTRIES[doc.country] || {}).locale || 'en');
          } catch (e) {}
          /* meta.finish(pdf, PDFLib): a last step before saving (the Factur-X PDF/A-3 container, le-docs-einvoice.js) */
          if (typeof meta.finish === 'function') return Promise.resolve(meta.finish(pdf, L)).then(function () { return pdf.save(meta.save || { useObjectStreams: true }); });
          return pdf.save({ useObjectStreams: true });
        });
      });
    });
  }

  function fileName(doc) {
    var t = D.title(doc.kind, doc.country, 'en').a;
    var base = (t + ' ' + (doc.number || '') + (doc.buyer && doc.buyer.name ? ' ' + doc.buyer.name : '')).replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '').replace(/\s+/g, '-').slice(0, 100);
    return (base || 'document') + '.pdf';
  }
  function pdf(doc, opts) { return layout(doc, opts).then(function (res) { return toPDF(res).then(function (bytes) { return { bytes: bytes, pages: res.pages.length, warnings: res.warnings, name: fileName(res.doc) }; }); }); }

  LE.docsRender = {
    DESIGNS: DESIGNS, GROUPS: GROUPS, seasonOn: seasonOn, design: design, layout: layout, toSVG: toSVG, toPDF: toPDF, pdf: pdf, webFonts: webFonts, fileName: fileName,
    palette: palette, contrast: contrast, mix: mix, inkOn: inkOn, lum: lum, _internals: { runs: runs, prepareFonts: prepareFonts, HEADERS: HEADERS },
    designsReady: designsReady, addDesigns: addDesigns, STAMPS: Object.keys(STAMPS), n2: n2,
    /* payment codes and e-invoice files load on demand */
    payReady: function () { return LE.docsPay ? Promise.resolve(LE.docsPay) : lazy('assets/js/le-docs-pay.js').then(function () { return LE.docsPay; }); },
    einvoiceReady: function () { return LE.docsEinvoice ? Promise.resolve(LE.docsEinvoice) : lazy('assets/js/le-docs-einvoice.js').then(function () { return LE.docsEinvoice; }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
