/* Quick maker: a movie poster of your own trip or event (V3, styles widened in the gallery pass). Genre conventions only
   (a names row, a big title, a tagline, the condensed credits block, a date); no studio names, logos, rating marks,
   festival laurels or awards. The five first styles keep their own code (legacy); every other style is data for one
   composer (LOOKS): a background, a photo placement and grade, decorations, and stacks of type that shrink together to
   fit their box. Boxes are percent of the width and of the safe height (stories keep the app chrome clear). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  function credits(v) {
    if (v.credits) return v.credits;
    var who = v.director || '';
    var names = (v.starring || []).filter(Boolean);
    var parts = [];
    if (who) parts.push('A ' + who + ' picture');
    parts.push('“' + v.title + '”');
    if (names.length) parts.push('Starring ' + names.join('  '));
    if (who) parts.push('Written and directed by ' + who);
    return parts.join('   ');
  }

  /* Item helpers: the same parts recur in most looks. */
  function names(font, o) { return Object.assign({ k: 'names', font: font || 'Inter', weight: 500, size: 1.8, min: 1.2, upper: true, track: 0.36, maxLines: 2 }, o || {}); }
  function bill(font, o) { return Object.assign({ k: 'credits', font: font || 'Inter', weight: 400, size: 1.35, min: 0.95, upper: true, track: 0.1, lh: 1.35, maxLines: 4, color: 'sub' }, o || {}); }
  function date(font, o) { return Object.assign({ k: 'date', font: font || 'Inter', weight: 600, size: 1.8, min: 1.2, upper: true, track: 0.32, maxLines: 1, gap: 1.4 }, o || {}); }
  function tag(font, o) { return Object.assign({ k: 'tagline', font: font || 'Inter', weight: 400, size: 2.4, min: 1.4, maxLines: 2, color: 'sub', gap: 1.6 }, o || {}); }
  function foot(align, font, o, d) { return { box: [8, 87, 84, 13], valign: 'bottom', align: align || 'center', on: o && o.on, items: [bill(font, o && o.bill), date(font, Object.assign({ gap: 1.2 }, d || {}))] }; }

  var LOOKS = {
    /* Luxury: art-house, festival and prestige one-sheets */
    arthouse: { name: 'Art-house', group: 'luxury', bg: '#ECE7DE', ink: '#1C1A17', sub: '#665F55',
      photo: { mode: 'box', box: [16, 12, 68, 48], adjust: { saturation: -22, fade: 8, grain: 6, warmth: 4 } },
      stacks: [
        { box: [8, 0, 84, 9], valign: 'top', align: 'center', items: [names('Inter', { color: 'sub', size: 1.6 })] },
        { box: [8, 64, 84, 21], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Instrument Serif', weight: 400, italic: true, size: 10, min: 4, lh: 0.98, maxLines: 2 },
          tag('Instrument Serif', { size: 3, gap: 1.4 })] },
        foot('center', 'Inter')] },
    festival: { name: 'Festival noir', group: 'luxury', bg: '#0D0D0D', ink: '#F2EEE6', sub: '#BDB6AA',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 22, grain: 8, vignette: 0.35 }, scrim: 'both', scrimColor: '#0A0A0A', scrimSize: 0.55 },
      deco: [{ t: 'frame', inset: 3.4, width: 0.12, color: 'rgba(242,238,230,0.55)', over: true }],
      stacks: [
        { box: [10, 2, 80, 12], valign: 'top', align: 'center', on: 'photo', items: [names('Cormorant Garamond', { weight: 600, size: 2.1, track: 0.32 })] },
        { box: [10, 56, 80, 28], valign: 'bottom', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Cormorant Garamond', weight: 500, size: 7.2, min: 3.2, upper: true, track: 0.14, lh: 1.04, maxLines: 3 },
          { k: 'rule', w: 6, h: 0.12, color: 'sub', gap: 2.2 },
          tag('Cormorant Garamond', { italic: true, size: 2.9, gap: 2 })] },
        foot('center', 'Inter', { on: 'photo' })] },
    auteur: { name: 'Auteur', group: 'luxury', bg: '#14261E', ink: '#EFE9DC', sub: '#C4B691',
      photo: { mode: 'box', box: [0, 0, 100, 57], fromTop: true, adjust: { saturation: -26, contrast: 8, warmth: 6, splitShadowHue: 150, splitShadowAmount: 14, grain: 6 } },
      stacks: [
        { box: [7, 61, 86, 26], valign: 'top', align: 'left', items: [
          names('Inter', { weight: 600, size: 1.6, track: 0.3, color: 'sub' }),
          { k: 'title', font: 'Bodoni Moda', weight: 400, italic: true, size: 10, min: 4, lh: 0.98, maxLines: 3, gap: 1.8 },
          tag('Inter', { size: 2.1, gap: 1.8 })] },
        foot('left', 'Inter')] },
    riviera: { name: 'Riviera', group: 'luxury', bg: '#EFE4D0', ink: '#2B2118', sub: '#7E5236',
      photo: { mode: 'arch', box: [19, 9, 62, 53], adjust: { warmth: 16, fade: 8, saturation: -8, splitHighlightHue: 35, splitHighlightAmount: 12 } },
      stacks: [
        { box: [8, 0, 84, 8], valign: 'top', align: 'center', items: [names('Inter', { color: 'sub', size: 1.6, track: 0.4 })] },
        { box: [8, 65, 84, 21], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Playfair Display', weight: 400, italic: true, size: 8.6, min: 3.6, lh: 1.02, maxLines: 2 },
          tag('Playfair Display', { size: 2.5, gap: 1.4 })] },
        foot('center', 'Inter')] },
    monolith: { name: 'Monolith', group: 'luxury', bg: '#0A0A0A', ink: '#EDE8DD', sub: '#A39C8F', acc: '#C9A96A',
      photo: { mode: 'box', box: [33, 9, 34, 50], adjust: { saturation: -100, contrast: 16, grain: 6 } },
      stacks: [
        { box: [8, 0, 84, 7], valign: 'top', align: 'center', items: [names('Inter', { color: 'sub', size: 1.5, track: 0.5 })] },
        { box: [8, 64, 84, 22], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Italiana', weight: 400, size: 8.4, min: 3.4, upper: true, track: 0.16, lh: 1.06, maxLines: 2 },
          { k: 'rule', w: 8, h: 0.12, color: 'acc', gap: 2.4 },
          tag('Inter', { size: 1.7, upper: true, track: 0.3, gap: 2.4 })] },
        foot('center', 'Inter')] },
    prestige: { name: 'Prestige', group: 'luxury', bg: '#0F0C09', ink: '#FFFFFF', sub: '#D9CDB8', acc: '#D6B46C',
      photo: { mode: 'full', adjust: { warmth: 10, contrast: 10, saturation: -10, vignette: 0.3, splitShadowHue: 200, splitShadowAmount: 10 }, scrim: 'both', scrimColor: '#0B0907', scrimSize: 0.58 },
      stacks: [
        { box: [8, 2, 84, 10], valign: 'top', align: 'center', on: 'photo', items: [names('Cinzel', { weight: 600, size: 2, track: 0.22 })] },
        { box: [8, 52, 84, 34], valign: 'bottom', align: 'center', on: 'photo', items: [
          tag('Cormorant Garamond', { italic: true, size: 3, color: 'sub', gap: 0 }),
          { k: 'title', font: 'Cinzel', weight: 700, size: 8, min: 3.4, track: 0.06, lh: 1.04, maxLines: 3, gap: 1.8 },
          { k: 'rule', w: 12, h: 0.14, color: 'acc', gap: 2 },
          date('Cinzel', { weight: 500, size: 2.2, color: 'acc', gap: 2 })] },
        { box: [8, 89, 84, 11], valign: 'bottom', align: 'center', on: 'photo', items: [bill('Inter')] }] },
    tableau: { name: 'Tableau', group: 'luxury', bg: '#F3EFE7', ink: '#151413', sub: '#5E5951',
      photo: { mode: 'box', box: [6, 6, 88, 62], adjust: { contrast: 4, saturation: -10, fade: 4 } },
      stacks: [
        { box: [6, 0, 88, 5], valign: 'top', align: 'left', items: [names('Inter', { weight: 600, size: 1.5, track: 0.3 })] },
        { box: [6, 71, 88, 16], valign: 'top', align: 'left', items: [
          { k: 'title', font: 'Gloock', weight: 400, size: 10, min: 4, lh: 0.96, track: -0.01, maxLines: 2 },
          tag('Inter', { size: 2, gap: 1.4 })] },
        foot('left', 'Inter')] },
    silk: { name: 'Silk', group: 'luxury', bg: { type: 'gradient', kind: 'linear', angle: 180, colors: ['#4A0F1A', '#1E0508'] }, solid: '#300A11', ink: '#F6E9DC', sub: '#E0BFA2',
      photo: { mode: 'circle', box: [21, 9, 58, 44], adjust: { warmth: 10, contrast: 6, saturation: -18, fade: 4 } },
      deco: [{ t: 'ring', around: 1.6, width: 0.12, color: 'sub' }],
      stacks: [
        { box: [8, 0, 84, 6], valign: 'top', align: 'center', items: [names('Inter', { color: 'sub', size: 1.5, track: 0.42 })] },
        { box: [8, 56, 84, 29], valign: 'middle', align: 'center', items: [
          { k: 'title', font: 'Cormorant Garamond', weight: 500, italic: true, size: 10, min: 4, lh: 0.98, maxLines: 3 },
          tag('Cormorant Garamond', { size: 2.8, gap: 1.6 })] },
        foot('center', 'Inter')] },
    minuit: { name: 'Minuit', group: 'luxury', bg: '#0B1530', ink: '#F1EBDD', sub: '#BAC4DA',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 18, grain: 6 }, tone: { color: '#7D97C9', blend: 'multiply' }, scrim: 'both', scrimColor: '#081026', scrimSize: 0.6 },
      stacks: [
        { box: [8, 2, 84, 8], valign: 'top', align: 'center', on: 'photo', shade: true, items: [names('Inter', { size: 1.6, track: 0.42 })] },
        { box: [8, 58, 84, 28], valign: 'bottom', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Bodoni Moda', weight: 700, size: 9, min: 3.6, upper: true, track: 0.03, lh: 0.98, maxLines: 3 },
          tag('Bodoni Moda', { italic: true, size: 2.6, gap: 1.8 })] },
        foot('center', 'Inter', { on: 'photo' })] },
    study: { name: 'Portrait study', group: 'luxury', bg: '#E9E4DB', ink: '#1A1816', sub: '#625B51',
      photo: { mode: 'box', box: [0, 0, 57, 100], fromTop: true, toBottom: true, adjust: { saturation: -30, contrast: 6, fade: 6, grain: 5 } },
      stacks: [
        { box: [61, 0, 34, 30], valign: 'top', align: 'left', items: [{ k: 'namesCol', font: 'Inter', weight: 600, size: 1.7, min: 1.1, upper: true, track: 0.24, lh: 1.7, maxLines: 6 }] },
        { box: [61, 34, 34, 46], valign: 'bottom', align: 'left', items: [
          { k: 'title', font: 'DM Serif Display', weight: 400, size: 7, min: 3, lh: 1.0, maxLines: 5 },
          tag('Inter', { size: 1.8, gap: 1.6, maxLines: 4 })] },
        { box: [61, 84, 34, 16], valign: 'bottom', align: 'left', items: [bill('Inter', { size: 1.15, maxLines: 6, track: 0.06 }), date('Inter', { size: 1.5, track: 0.2, gap: 1.2 })] }] },

    /* Established genres */
    horror: { name: 'Horror', bg: '#060505', ink: '#ECE6E0', sub: '#D3302A',
      photo: { mode: 'full', adjust: { saturation: -85, contrast: 30, exposure: -0.2, grain: 22, vignette: 0.7 }, scrim: 'both', scrimColor: '#040303', scrimSize: 0.5 },
      stacks: [
        { box: [8, 2, 84, 12], valign: 'top', align: 'center', on: 'photo', items: [tag('Cormorant Garamond', { weight: 600, size: 2.6, upper: true, track: 0.3, gap: 0 })] },
        { box: [8, 60, 84, 26], valign: 'bottom', align: 'center', on: 'photo', items: [
          names('Cormorant Garamond', { weight: 600, size: 1.8, track: 0.3 }),
          { k: 'title', font: 'Cormorant Garamond', weight: 700, size: 8.6, min: 3.6, upper: true, track: 0.22, lh: 1.0, maxLines: 3, gap: 1.8 }] },
        foot('center', 'Inter', { on: 'photo' }, { color: 'sub' })] },
    scifi: { name: 'Sci-fi', bg: '#05080F', ink: '#E6F1FF', sub: '#7FD3FF',
      photo: { mode: 'full', adjust: { contrast: 18, saturation: -30, exposure: -0.08, splitShadowHue: 195, splitShadowAmount: 30, splitHighlightHue: 30, splitHighlightAmount: 10 }, scrim: 'bottom', scrimColor: '#03060C', scrimSize: 0.55 },
      deco: [{ t: 'line', box: [30, 74, 40, 0], width: 0.1, color: 'rgba(127,211,255,0.7)', over: true }],
      stacks: [
        { box: [8, 2, 84, 8], valign: 'top', align: 'center', on: 'photo', shade: true, items: [names('Orbitron', { weight: 500, size: 1.5, track: 0.4 })] },
        { box: [6, 56, 88, 17], valign: 'bottom', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Orbitron', weight: 900, size: 7.4, min: 3, upper: true, track: 0.2, lh: 1.08, maxLines: 2 }] },
        { box: [8, 76, 84, 9], valign: 'top', align: 'center', on: 'photo', items: [tag('Orbitron', { weight: 400, size: 1.6, upper: true, track: 0.3, gap: 0 })] },
        foot('center', 'Inter', { on: 'photo' }, { color: 'sub' })] },
    romance: { name: 'Romance', bg: '#F7E8E2', ink: '#FFFFFF', sub: '#FBE9E2',
      photo: { mode: 'full', adjust: { warmth: 18, exposure: 0.04, contrast: -4, fade: 10, saturation: -4 }, scrim: 'bottom', scrimColor: '#5A2A2E', scrimSize: 0.5 },
      stacks: [
        { box: [8, 2, 84, 8], valign: 'top', align: 'center', on: 'photo', shade: true, items: [names('Montserrat', { weight: 600, size: 1.7, track: 0.3 })] },
        { box: [6, 58, 88, 28], valign: 'bottom', align: 'center', on: 'photo', items: [
          tag('Montserrat', { size: 2, upper: true, track: 0.2, gap: 0 }),
          { k: 'title', font: 'Parisienne', weight: 400, size: 11, min: 4.4, lh: 1.05, maxLines: 2, gap: 1, shadow: true }] },
        foot('center', 'Montserrat', { on: 'photo' })] },
    comedy: { name: 'Comedy', bg: '#FFFFFF', ink: '#121212', sub: '#4A4A4A', acc: '#D62828',
      photo: { mode: 'box', box: [0, 22, 100, 48], adjust: { saturation: 14, contrast: 8, exposure: 0.04 } },
      stacks: [
        { box: [6, 0, 88, 6], valign: 'top', align: 'center', items: [names('Archivo', { weight: 700, size: 1.9, track: 0.08 })] },
        { box: [6, 7, 88, 14], valign: 'middle', align: 'center', items: [tag('Archivo', { weight: 500, size: 2.6, italic: true, color: 'ink', gap: 0 })] },
        { box: [5, 72, 90, 15], valign: 'top', align: 'center', items: [{ k: 'title', font: 'Archivo Black', weight: 400, size: 11, min: 4, upper: true, lh: 0.92, track: -0.02, maxLines: 2, color: 'acc' }] },
        foot('center', 'Archivo')] },
    western: { name: 'Western', bg: '#E4CFA6', ink: '#3A220F', sub: '#6B4220',
      photo: { mode: 'box', box: [6, 10, 88, 52], adjust: { saturation: -55, warmth: 30, contrast: 14, grain: 18, fade: 8, vignette: 0.3 } },
      deco: [{ t: 'frame', inset: 3, width: 0.5, color: 'ink' }],
      stacks: [
        { box: [8, 0, 84, 8], valign: 'top', align: 'center', items: [names('Alfa Slab One', { weight: 400, size: 2, track: 0.14 })] },
        { box: [6, 65, 88, 21], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Rye', weight: 400, size: 8.4, min: 3.4, upper: true, lh: 1.04, maxLines: 2 },
          tag('Libre Baskerville', { italic: true, size: 2.3, gap: 1.4 })] },
        foot('center', 'Libre Baskerville', { bill: { weight: 700 } })] },
    noir: { name: 'Film noir', bg: '#121110', ink: '#F4EBD7', sub: '#E3B43C',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 40, grain: 16, vignette: 0.5, exposure: -0.06 }, scrim: 'bottom', scrimColor: '#0B0A09', scrimSize: 0.5 },
      stacks: [
        { box: [7, 2, 86, 14], valign: 'top', align: 'left', on: 'photo', shade: true, items: [names('Oswald', { weight: 500, size: 2.2, track: 0.14, color: 'sub' })] },
        { box: [7, 56, 86, 30], valign: 'bottom', align: 'left', on: 'photo', items: [
          tag('Abril Fatface', { size: 2.6, color: 'ink', gap: 0 }),
          { k: 'title', font: 'Abril Fatface', weight: 400, size: 11, min: 4, lh: 0.98, maxLines: 3, gap: 1.2, rot: -4 }] },
        foot('left', 'Oswald', { on: 'photo' }, { color: 'sub' })] },
    family: { name: 'Family adventure', bg: { type: 'gradient', kind: 'linear', angle: 180, colors: ['#7FC8F8', '#D9F0FF'] }, solid: '#A9DBFB', ink: '#16325C', sub: '#264E86',
      photo: { mode: 'box', box: [8, 12, 84, 50], radius: 4, adjust: { saturation: 16, exposure: 0.04, contrast: 6 }, border: { width: 1, color: '#FFFFFF' } },
      stacks: [
        { box: [8, 0, 84, 9], valign: 'top', align: 'center', on: '#A9DBFB', items: [names('Baloo 2', { weight: 700, size: 2.2, track: 0.06 })] },
        { box: [6, 65, 88, 21], valign: 'top', align: 'center', on: '#C4E6FD', items: [
          { k: 'title', font: 'Lilita One', weight: 400, size: 10, min: 4, lh: 0.96, maxLines: 2, color: '#E8562A' },
          tag('Baloo 2', { weight: 600, size: 2.4, color: 'ink', gap: 1 })] },
        foot('center', 'Baloo 2', { on: '#D2ECFE', bill: { color: 'ink', weight: 500 } })] },
    documentary: { name: 'Documentary', bg: '#FFFFFF', ink: '#111111', sub: '#555555', acc: '#111111',
      photo: { mode: 'box', box: [0, 0, 100, 60], fromTop: true, adjust: { contrast: 8, saturation: -8 } },
      deco: [{ t: 'rect', box: [6, 64, 12, 0.6], fill: 'acc' }],
      stacks: [
        { box: [6, 67, 88, 20], valign: 'top', align: 'left', items: [
          { k: 'title', font: 'Inter Tight', weight: 800, size: 8.4, min: 3.4, lh: 0.96, track: -0.035, maxLines: 3 },
          tag('Inter Tight', { size: 2.4, gap: 1.6 })] },
        { box: [6, 88, 88, 12], valign: 'bottom', align: 'left', items: [names('Inter Tight', { weight: 600, size: 1.6, track: 0.1, color: 'ink' }), bill('Inter Tight', { gap: 1 }), date('Inter Tight', { gap: 1 })] }] },
    action: { name: 'Action', bg: '#0B0E12', ink: '#FFFFFF', sub: '#FF9F43',
      photo: { mode: 'full', adjust: { contrast: 24, saturation: 10, splitShadowHue: 190, splitShadowAmount: 34, splitHighlightHue: 28, splitHighlightAmount: 30, vignette: 0.35 }, scrim: 'both', scrimColor: '#070A0D', scrimSize: 0.5 },
      stacks: [
        { box: [6, 2, 88, 8], valign: 'top', align: 'center', on: 'photo', items: [names('Bebas Neue', { weight: 400, size: 3, track: 0.1 })] },
        { box: [4, 58, 92, 28], valign: 'bottom', align: 'center', on: 'photo', items: [
          tag('Bebas Neue', { size: 3.4, track: 0.14, color: 'sub', gap: 0, upper: true }),
          { k: 'title', font: 'Bebas Neue', weight: 400, size: 20, min: 6, lh: 0.86, upper: true, maxLines: 2, gap: 0.8 }] },
        foot('center', 'Bebas Neue', { on: 'photo', bill: { size: 1.8, track: 0.04 } }, { size: 3, track: 0.1, color: 'sub' })] },
    epic: { name: 'Epic', bg: '#120D08', ink: '#F6E7C4', sub: '#D9B36A',
      photo: { mode: 'full', adjust: { warmth: 22, contrast: 16, saturation: -12, vignette: 0.45, fade: 4 }, scrim: 'both', scrimColor: '#0E0905', scrimSize: 0.52 },
      stacks: [
        { box: [8, 2, 84, 10], valign: 'top', align: 'center', on: 'photo', items: [tag('Cinzel', { weight: 500, size: 2, upper: true, track: 0.3, color: 'ink', gap: 0, shadow: true })] },
        { box: [5, 56, 90, 30], valign: 'bottom', align: 'center', on: 'photo', items: [
          names('Cinzel', { weight: 600, size: 1.9, track: 0.24 }),
          { k: 'title', font: 'Cinzel', weight: 900, size: 11, min: 4, upper: true, lh: 0.98, maxLines: 2, gap: 1.6, color: 'sub', shadow: true }] },
        foot('center', 'Cinzel', { on: 'photo', bill: { weight: 500 } }, { color: 'sub' })] },
    neonoir: { name: 'Neo-noir', bg: '#0A0612', ink: '#FFFFFF', sub: '#FF4FB8', glow: true,
      photo: { mode: 'full', adjust: { contrast: 22, saturation: 20, exposure: -0.1, splitShadowHue: 280, splitShadowAmount: 40, splitHighlightHue: 190, splitHighlightAmount: 30 }, scrim: 'bottom', scrimColor: '#08040F', scrimSize: 0.55 },
      stacks: [
        { box: [8, 2, 84, 8], valign: 'top', align: 'center', on: 'photo', items: [names('Syne', { weight: 600, size: 1.7, color: '#8AF4FF' })] },
        { box: [6, 58, 88, 28], valign: 'bottom', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Syne', weight: 800, size: 10, min: 4, upper: true, lh: 0.94, track: -0.01, maxLines: 3, color: 'sub' },
          tag('Syne', { weight: 500, size: 2, upper: true, track: 0.24, color: '#8AF4FF', gap: 2 })] },
        foot('center', 'Syne', { on: 'photo' }, { color: '#8AF4FF' })] },
    vhs: { name: 'VHS eighties', bg: '#0C0C10', ink: '#FFFFFF', sub: '#FFD166',
      deco: [{ t: 'stripes', box: [0, 60, 100, 6], colors: ['#EF476F', '#F78C6B', '#FFD166', '#06D6A0', '#118AB2'] }],
      photo: { mode: 'box', box: [0, 0, 100, 58], fromTop: true, adjust: { contrast: 18, saturation: 22, grain: 18, vignette: 0.3 } },
      stacks: [
        { box: [6, 69, 88, 17], valign: 'top', align: 'left', items: [
          { k: 'title', font: 'Russo One', weight: 400, size: 8.6, min: 3.4, upper: true, lh: 0.96, maxLines: 2, italic: false, rot: -3 },
          tag('Audiowide', { size: 2, color: 'sub', gap: 1.6, upper: true })] },
        { box: [6, 2, 88, 8], valign: 'top', align: 'left', on: 'photo', shade: true, items: [names('Audiowide', { weight: 400, size: 1.7, track: 0.16 })] },
        foot('left', 'Audiowide', null, { color: 'sub' })] },
    grindhouse: { name: 'Grindhouse', bg: '#E9C67E', ink: '#2A120A', sub: '#8E1B10',
      photo: { mode: 'box', box: [6, 15, 88, 46], adjust: { saturation: -40, contrast: 34, warmth: 30, grain: 36, fade: 10, vignette: 0.4 } },
      deco: [{ t: 'rect', box: [0, 0, 100, 100], fill: { type: 'linear', angle: 90, colors: ['rgba(120,60,10,0)', 'rgba(120,60,10,0.18)'] }, raw: true }],
      stacks: [
        { box: [6, 0, 88, 13], valign: 'middle', align: 'center', items: [tag('Alfa Slab One', { size: 2.6, upper: true, color: 'ink', gap: 0 })] },
        { box: [5, 64, 90, 22], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Alfa Slab One', weight: 400, size: 11, min: 4, upper: true, lh: 0.94, maxLines: 2, color: 'sub' },
          names('Oswald', { weight: 700, size: 2.2, track: 0.1, color: 'ink', gap: 1.4 })] },
        foot('center', 'Oswald', { bill: { color: 'ink', weight: 500 } }, { color: 'sub' })] },
    newwave: { name: 'New wave', bg: '#F4F1EA', ink: '#111111', sub: '#3D3D3D', acc: '#D7261E',
      photo: { mode: 'box', box: [0, 0, 100, 70], fromTop: true, adjust: { saturation: -100, contrast: 22, grain: 10 } },
      deco: [{ t: 'rect', box: [0, 66, 100, 13], fill: 'acc', over: true }],
      stacks: [
        { box: [5, 66, 90, 13], valign: 'middle', align: 'left', on: 'acc', items: [{ k: 'title', font: 'Oswald', weight: 700, size: 8, min: 3, upper: true, lh: 0.96, maxLines: 2, color: '#FFFFFF' }] },
        { box: [5, 81, 90, 6], valign: 'top', align: 'left', items: [names('Oswald', { weight: 500, size: 2, track: 0.12, color: 'ink' })] },
        foot('left', 'Oswald')] },
    masala: { name: 'Masala', bg: { type: 'gradient', kind: 'linear', angle: 165, colors: ['#5B0B3A', '#B3123D', '#F2711C'] }, solid: '#A5123F', ink: '#FFF4D6', sub: '#FFD36B',
      photo: { mode: 'box', box: [5, 9, 90, 54], radius: 1, adjust: { saturation: 22, contrast: 12, warmth: 10, vignette: 0.25 }, border: { width: 0.6, color: '#FFD36B' } },
      stacks: [
        { box: [6, 0, 88, 8], valign: 'top', align: 'center', on: 'photo', items: [names('Montserrat', { weight: 700, size: 1.9, track: 0.16, color: 'sub' })] },
        { box: [5, 65, 90, 21], valign: 'top', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Rozha One', weight: 400, size: 10, min: 4, lh: 0.98, maxLines: 2, color: 'sub', shadow: true },
          tag('Montserrat', { weight: 600, size: 2.2, color: 'ink', gap: 1 })] },
        foot('center', 'Montserrat', { on: 'photo', bill: { color: 'ink' } }, { color: 'sub' })] },
    mystery: { name: 'Mystery', bg: '#0E2A2C', ink: '#EAF2EF', sub: '#9FC7BE', acc: '#D9B26A',
      photo: { mode: 'circle', box: [17, 10, 66, 48], adjust: { saturation: -60, contrast: 18, splitShadowHue: 170, splitShadowAmount: 24, vignette: 0.4 } },
      deco: [{ t: 'ring', around: 2.6, width: 0.2, color: 'acc' }],
      stacks: [
        { box: [8, 0, 84, 7], valign: 'top', align: 'center', items: [names('Playfair Display', { weight: 700, size: 1.7, track: 0.2, color: 'sub' })] },
        { box: [6, 62, 88, 24], valign: 'top', align: 'center', items: [
          { k: 'title', font: 'Playfair Display', weight: 900, size: 8.4, min: 3.4, upper: true, lh: 1.0, maxLines: 3 },
          tag('Playfair Display', { italic: true, size: 2.6, gap: 1.6 })] },
        foot('center', 'Inter', null, { color: 'acc' })] },
    musical: { name: 'Musical', bg: { type: 'gradient', kind: 'radial', colors: ['#3A2A12', '#0B0906'] }, solid: '#1A140B', ink: '#F8EBC8', sub: '#D9B25F',
      photo: { mode: 'arch', box: [24, 8, 52, 52], adjust: { warmth: 18, contrast: 12, saturation: -6, vignette: 0.3 } },
      deco: [{ t: 'frame', inset: 3, width: 0.2, color: 'sub' }, { t: 'frame', inset: 4.2, width: 0.08, color: 'sub' }],
      stacks: [
        { box: [10, 0, 80, 7], valign: 'top', align: 'center', on: '#1A140B', items: [names('Poiret One', { weight: 400, size: 2, track: 0.24, color: 'sub' })] },
        { box: [8, 63, 84, 23], valign: 'top', align: 'center', on: '#1A140B', items: [
          { k: 'title', font: 'Poiret One', weight: 400, size: 8.6, min: 3.4, upper: true, track: 0.1, lh: 1.04, maxLines: 2 },
          tag('Poiret One', { size: 2.6, gap: 1.6 })] },
        foot('center', 'Poiret One', { on: '#1A140B', bill: { size: 1.5 } }, { color: 'sub' })] },
    cutout: { name: 'Cut-out', bg: '#E8602C', ink: '#141210', sub: '#2B1D14', accentIs: 'bg',
      deco: [{ t: 'rect', box: [8, 14, 22, 46], fill: '#141210' }, { t: 'rect', box: [70, 30, 22, 30], fill: '#141210' }, { t: 'circle', box: [56, 8, 18, 9], fill: '#F4EEDC', circle: true }],
      photo: { mode: 'box', box: [26, 20, 48, 40], adjust: { saturation: -100, contrast: 34 } },
      stacks: [
        { box: [8, 0, 84, 7], valign: 'top', align: 'left', items: [names('Oswald', { weight: 500, size: 2, track: 0.14, color: 'ink' })] },
        { box: [8, 64, 84, 22], valign: 'top', align: 'left', items: [
          { k: 'title', font: 'League Gothic', weight: 400, size: 15, min: 5, upper: true, lh: 0.88, maxLines: 2 },
          tag('Oswald', { weight: 400, size: 2.2, color: 'ink', gap: 1 })] },
        foot('left', 'Oswald', { bill: { color: 'ink' } })] },
    sports: { name: 'Sports drama', bg: '#0B0D10', ink: '#FFFFFF', sub: '#F2C230',
      photo: { mode: 'full', adjust: { contrast: 26, saturation: -20, vignette: 0.35, splitHighlightHue: 40, splitHighlightAmount: 16 }, scrim: 'bottom', scrimColor: '#07090B', scrimSize: 0.55 },
      deco: [{ t: 'rect', box: [6, 62, 1.4, 22], fill: 'sub', over: true }],
      stacks: [
        { box: [6, 2, 88, 8], valign: 'top', align: 'left', on: 'photo', shade: true, items: [names('Teko', { weight: 500, size: 3, track: 0.08 })] },
        { box: [10, 60, 84, 26], valign: 'bottom', align: 'left', on: 'photo', items: [
          tag('Teko', { weight: 400, size: 3.2, color: 'sub', gap: 0, upper: true }),
          { k: 'title', font: 'Teko', weight: 700, size: 16, min: 5, upper: true, lh: 0.82, maxLines: 2, gap: 0.6 }] },
        foot('left', 'Teko', { on: 'photo', bill: { size: 2, track: 0.04 } }, { size: 2.8, color: 'sub' })] }
  };
  var ORDER = ['arthouse', 'festival', 'auteur', 'riviera', 'monolith', 'prestige', 'tableau', 'silk', 'minuit', 'study',
    'horror', 'scifi', 'romance', 'comedy', 'western', 'noir', 'family', 'documentary', 'action', 'epic', 'neonoir', 'vhs', 'grindhouse', 'newwave', 'masala', 'mystery', 'musical', 'cutout', 'sports'];

  /* ---------- The composer ---------- */
  function compose(S, v, env) {
    var W = env.W, H = env.H, C = env.color, u = W / 100;
    var top = env.tall ? 20 * u : 6 * u, bottom = env.tall ? 25 * u : 5 * u, Hs = H - top - bottom;
    var cast = (v.starring || []).filter(Boolean);
    var bg = S.bg, ink = S.ink, sub = S.sub || S.ink, acc = S.acc || sub;
    if (v.accent) {
      if (S.accentIs === 'bg') { bg = v.accent; ink = C.readable(bg, [S.ink, '#111111', '#FFFFFF']); sub = C.contrast(sub, bg) >= 4.5 ? sub : ink; }
      else acc = v.accent;
    }
    var solid = typeof bg === 'string' ? bg : (S.solid || '#808080');
    var page = env.page(bg), L = [];
    function P(b, o) {
      o = o || {};
      if (o.raw) return { x: b[0] * u, y: b[1] * H / 100, w: b[2] * u, h: b[3] * H / 100 };
      var y = top + b[1] * Hs / 100, h = b[3] * Hs / 100;
      if (o.fromTop) { h += y; y = 0; }
      if (o.toBottom) h = H - y;
      if (o.circle) { var d = Math.min(b[2] * u, h); return { x: b[0] * u + (b[2] * u - d) / 2, y: y, w: d, h: d }; }
      return { x: b[0] * u, y: y, w: b[2] * u, h: h };
    }
    function col(c, on) {
      var x = c === 'ink' ? ink : c === 'sub' ? sub : c === 'acc' ? acc : c === 'bg' ? solid : (c || ink);
      return on ? C.ensure(x, on, 4.5) : x;
    }
    function textOf(k) {
      if (k === 'names') return cast.join('     ');
      if (k === 'namesCol') return cast.join('\n');
      if (k === 'credits') return credits(v);
      return v[k] ? String(v[k]) : '';
    }
    var NAME = { names: 'Starring', namesCol: 'Starring', credits: 'Credits block', title: 'Title', tagline: 'Tagline', date: 'Date line' };
    var ID = { namesCol: 'starring', names: 'starring' };
    function decoLayer(d, i) {
      var b = d.around != null ? { x: pr.x - d.around * u, y: pr.y - d.around * u, w: pr.w + 2 * d.around * u, h: pr.h + 2 * d.around * u } : P(d.box || [0, 0, 100, 100], d), id = 'deco-' + (i + 1), name = d.name || 'Decoration';
      var fill = d.fill ? (typeof d.fill === 'object' ? d.fill : col(d.fill)) : null, color = d.color ? (/^(ink|sub|acc|bg)$/.test(d.color) ? col(d.color) : d.color) : ink;
      var lw = Math.max(1, (d.width || 0.15) * u);
      if (d.t === 'frame') { var ins = d.inset * u; return env.rect({ id: id, name: 'Frame', x: ins, y: ins, w: W - 2 * ins, h: H - 2 * ins, fill: { type: 'none' }, stroke: { width: lw, color: color } }); }
      if (d.t === 'line') return env.rect({ id: id, name: 'Rule', x: b.x, y: b.y, w: b.w, h: lw, fill: color });
      if (d.t === 'rect') return env.rect({ id: id, name: name, x: b.x, y: b.y, w: b.w, h: Math.max(1, b.h), fill: fill || color });
      if (d.t === 'circle') return env.ellipse({ id: id, name: 'Circle', x: b.x, y: b.y, w: b.w, h: b.h, fill: fill || color });
      if (d.t === 'ring') return env.ellipse({ id: id, name: 'Ring', x: b.x, y: b.y, w: b.w, h: b.h, fill: { type: 'none' }, stroke: { width: lw, color: color } });
      var bw = Math.round(b.w), bh = Math.round(b.h), m = '';
      if (d.t === 'stripes') { var sh = bh / d.colors.length; d.colors.forEach(function (c, k) { m += '<rect x="0" y="' + (k * sh).toFixed(1) + '" width="' + bw + '" height="' + (sh + 0.5).toFixed(1) + '" fill="' + c + '"/>'; }); }
      return env.svg({ id: id, name: name, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + bw + ' ' + bh + '">' + m + '</svg>', x: b.x, y: b.y, w: bw, h: bh });
    }
    var ph = S.photo || { mode: 'full' };
    var pr = ph.mode === 'full' ? { x: 0, y: 0, w: W, h: H } : P(ph.box, { fromTop: ph.fromTop, toBottom: ph.toBottom, circle: ph.mode === 'circle' });
    (S.deco || []).forEach(function (d, i) { if (!d.over) L.push(decoLayer(d, i)); });
    var pspec = { id: 'photo', name: 'Hero photo', src: v.photo, x: pr.x, y: pr.y, w: pr.w, h: pr.h, label: 'Add your hero photo', focus: { x: 0.5, y: 0.35 }, adjust: ph.adjust || null, radius: ph.radius ? ph.radius * u : 0 };
    if (ph.mode === 'circle') pspec.mask = 'ellipse';
    if (ph.mode === 'arch') pspec.maskPath = 'M0 ' + pr.h + 'L0 ' + (pr.w / 2) + 'A' + (pr.w / 2) + ' ' + (pr.w / 2) + ' 0 0 1 ' + pr.w + ' ' + (pr.w / 2) + 'L' + pr.w + ' ' + pr.h + 'Z';
    if (!v.photo && ph.mode === 'full' && C.isDark(solid)) pspec.opacity = 0.16;
    if (ph.border) pspec.border = { width: ph.border.width * u, color: ph.border.color };
    L.push(env.photo(pspec));
    if (ph.tone && v.photo) L.push(env.rect({ id: 'tone', name: 'Colour tone', x: pr.x, y: pr.y, w: pr.w, h: pr.h, fill: col(ph.tone.color), blend: ph.tone.blend || 'multiply' }));
    if (ph.scrim && v.photo) {
      var sc = ph.scrimColor || '#000000', ss = ph.scrimSize || 0.46;
      if (ph.scrim === 'bottom' || ph.scrim === 'both') L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: H * (1 - ss), w: W, h: H * ss, fill: { type: 'linear', angle: 90, colors: [C.rgba(sc, 0), C.rgba(sc, 0.72), C.rgba(sc, 0.96)] } }));
      if (ph.scrim === 'top' || ph.scrim === 'both') L.push(env.rect({ id: 'scrim-top', name: 'Shade', x: 0, y: 0, w: W, h: top + Hs * 0.2, fill: { type: 'linear', angle: 90, colors: [C.rgba(sc, 0.8), C.rgba(sc, 0.4), C.rgba(sc, 0)] } }));
    }
    (S.deco || []).forEach(function (d, i) { if (d.over) L.push(decoLayer(d, i)); });

    (S.stacks || []).forEach(function (st, si) {
      var box = P(st.box);
      var on = st.on === 'photo' ? (v.photo ? null : solid) : st.on === 'acc' ? acc : (st.on && st.on.charAt(0) === '#' ? st.on : (typeof bg === 'string' ? bg : null));
      var items = st.items.filter(function (it) { return it.k === 'rule' || textOf(it.k); });
      if (!items.some(function (it) { return it.k !== 'rule'; })) return;
      function spec(it, k) {
        return { text: textOf(it.k), x: box.x, w: box.w, font: it.font, weight: it.weight || 400, italic: !!it.italic, size: it.size * u * k, min: (it.min || it.size * 0.5) * u * k, maxLines: it.maxLines || 3, lineHeight: it.lh || 1.15, uppercase: !!it.upper, tracking: it.track || 0, align: st.align || 'left', balance: st.align === 'center' };
      }
      function total(k) {
        var t = 0;
        items.forEach(function (it, i) {
          var g = i ? (it.gap == null ? 1 : it.gap) * u * k : 0;
          t += g + (it.k === 'rule' ? Math.max(1, it.h * u) : Math.ceil(env.fit(spec(it, k)).height + 1));
        });
        return t;
      }
      var k = 1;
      for (var tries = 0; tries < 10 && total(k) > box.h; tries++) k *= 0.88;
      var hTot = total(k);
      var y = st.valign === 'bottom' ? box.y + box.h - hTot : st.valign === 'middle' ? box.y + (box.h - hTot) / 2 : box.y;
      items.forEach(function (it, i) {
        if (i) y += (it.gap == null ? 1 : it.gap) * u * k;
        if (it.k === 'rule') {
          var rw = it.w * u, rx = st.align === 'center' ? box.x + (box.w - rw) / 2 : st.align === 'right' ? box.x + box.w - rw : box.x;
          L.push(env.rect({ id: 'rule', name: 'Rule', x: rx, y: y, w: rw, h: Math.max(1, it.h * u), fill: col(it.color || 'acc') }));
          y += Math.max(1, it.h * u);
          return;
        }
        var sp = spec(it, k);
        sp.id = ID[it.k] || it.k; sp.name = NAME[it.k] || 'Words'; sp.y = y;
        sp.color = col(it.color || 'ink', on);
        if (it.rot) sp.rotation = it.rot;
        if (S.glow) sp.shadow = { color: C.rgba(sp.color, 0.7), blur: 1.6 * u * k, x: 0, y: 0 };
        else if (it.shadow || (st.on === 'photo' && st.shade)) sp.shadow = { color: 'rgba(0,0,0,0.55)', blur: 1.2 * u, x: 0, y: 0.25 * u };
        var t = env.text(sp);
        L.push(t);
        y = t.y + t.h;
      });
    });
    page.layers = L;
    return page;
  }

  var STYLES = [
    { id: 'blockbuster', name: 'Blockbuster' },
    { id: 'thriller', name: 'Thriller' },
    { id: 'indie', name: 'Indie' },
    { id: 'retro', name: 'Seventies' },
    { id: 'swiss', name: 'Swiss' }
  ];
  ORDER.forEach(function (id) { var s = { id: id, name: LOOKS[id].name }; if (LOOKS[id].group) s.group = LOOKS[id].group; STYLES.push(s); });

  LE.makers.register({
    id: 'movieposter',
    name: 'Movie poster',
    category: 'Social',
    summary: 'Your trip or event as a film poster: title, tagline, the cast and the credits.',
    keywords: ['movie', 'film', 'poster', 'cinema', 'trip', 'holiday', 'starring', 'premiere', 'blockbuster', 'event', 'one sheet'],
    sizes: [
      { id: 'onesheet', name: 'Poster 2:3', w: 1080, h: 1620 },
      'portrait',
      'story'
    ],
    inputs: [
      { key: 'title', label: 'Title', type: 'text', required: true, max: 40, placeholder: 'The Long Way Round' },
      { key: 'tagline', label: 'Tagline', type: 'text', max: 90, placeholder: 'Four friends. One car. No plan.' },
      { key: 'starring', label: 'Starring', type: 'list', max: 4, cellMax: 28, placeholder: 'A name' },
      { key: 'date', label: 'Date line', type: 'text', max: 32, placeholder: 'Summer 2026' },
      { key: 'director', label: 'A film by', type: 'text', max: 40, placeholder: 'Maya Iyer' },
      { key: 'credits', label: 'Credits block', type: 'longtext', max: 300, maxLines: 4, hint: 'Leave empty to write it from the names above.' },
      { key: 'photo', label: 'Hero photo', type: 'photo' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: STYLES,
    sample: { values: {
      title: 'The Long Way Round', tagline: 'Four friends. One car. No plan.', starring: ['Maya Iyer', 'Dev Shah', 'Lina Park', 'Tom Ade'],
      date: 'Summer 2026', director: 'Maya Iyer', photo: 'sample:people-08'
    } },
    build: function (v, env) {
      if (LOOKS[env.style]) return { name: 'Poster — ' + v.title, pages: [compose(LOOKS[env.style], v, env)] };
      return legacy(v, env);
    }
  });

  /* The first five styles, unchanged. */
  function legacy(v, env) {
      var W = env.W, H = env.H, C = env.color, style = env.style;
      var u = W / 100;
      var top = env.tall ? 20 * u : 6 * u, bottom = env.tall ? 25 * u : 5 * u, M = 7 * u;
      var names = (v.starring || []).filter(Boolean);
      var block = credits(v);
      var L = [], page;

      function namesRow(y, w, x, color, font, size, align) {
        if (!names.length) return null;
        return env.text({ id: 'starring', name: 'Starring', text: names.join('     '), x: x, y: y, w: w, font: font || 'Oswald', weight: 700, size: size || 3.4 * u, min: 1.8 * u, maxLines: 2, uppercase: true, tracking: 0.12, align: align || 'center', color: color, balance: true });
      }
      function billing(y, w, x, color, align) {
        return env.text({ id: 'credits', name: 'Credits block', text: block, x: x, y: y, w: w, font: 'Oswald', weight: 400, size: 2.3 * u, min: 1.3 * u, maxLines: 4, lineHeight: 1.15, uppercase: true, tracking: 0.04, align: align || 'center', color: color, balance: true });
      }
      /* Stacks layers bottom-up from yBottom, with gaps; returns the top. */
      function stackUp(list, yBottom, gaps) {
        var y = yBottom;
        for (var i = list.length - 1; i >= 0; i--) { var l = list[i]; if (!l) continue; l.y = y - l.h; y = l.y - (gaps[i] || 0); }
        return y;
      }
      function scrim(y0, h, to, from) {
        return env.rect({ id: 'scrim', name: 'Shade', x: 0, y: y0, w: W, h: h, fill: { type: 'linear', angle: from ? -90 : 90, colors: [C.rgba(to, 0), C.rgba(to, 0.72), C.rgba(to, 0.96)] } });
      }

      if (style === 'blockbuster' || style === 'thriller') {
        var thr = style === 'thriller';
        var dark = thr ? '#0B0B0D' : '#0A0D14';
        var acc = v.accent || (thr ? '#E0322B' : '#F2B33D');
        page = env.page(dark);
        var heroH = v.photo ? H : Math.round(H * 0.56);
        L.push(env.photo({ id: 'photo', name: 'Hero photo', src: v.photo, x: 0, y: 0, w: W, h: heroH, label: 'Add your hero photo', focus: { x: 0.5, y: 0.35 },
          adjust: thr ? { saturation: -100, contrast: 28, exposure: -0.06, vignette: 0.4, grain: 12 } : { contrast: 10, saturation: 8, vignette: 0.3 } }));
        if (v.photo) {
          L.push(scrim(H * 0.38, H * 0.62, dark));
          L.push(scrim(0, H * 0.3, dark, true));
        }
        var white = '#FFFFFF', soft = thr ? '#C9C9CC' : '#D8DCE6';
        var accT = C.ensure(acc, dark, 4.5);
        var nr = namesRow(top, W - 2 * M, M, white);
        if (nr) L.push(nr);
        var tag = v.tagline ? env.text({ id: 'tagline', name: 'Tagline', text: v.tagline, x: M, y: 0, w: W - 2 * M, font: thr ? 'Oswald' : 'Oswald', weight: 400, size: 3.6 * u, min: 2 * u, maxLines: 2, uppercase: true, tracking: thr ? 0.3 : 0.14, align: 'center', color: thr ? soft : white, balance: true }) : null;
        var title = env.text({ id: 'title', name: 'Title', text: v.title, x: M * 0.7, y: 0, w: W - 1.4 * M, font: thr ? 'Anton' : 'Bebas Neue', weight: 400, size: (thr ? 15 : 21) * u, min: 6 * u, maxLines: 3, lineHeight: thr ? 1.0 : 0.88, uppercase: true, tracking: thr ? 0.04 : 0.01, align: 'center', color: white, balance: true });
        var rule = thr ? env.rect({ id: 'rule', name: 'Rule', x: W / 2 - 9 * u, y: 0, w: 18 * u, h: 0.6 * u, fill: acc }) : null;
        var date = v.date ? env.text({ id: 'date', name: 'Date line', text: v.date, x: M, y: 0, w: W - 2 * M, font: thr ? 'Oswald' : 'Bebas Neue', weight: thr ? 700 : 400, size: (thr ? 3.4 : 5.4) * u, min: 2 * u, maxLines: 1, uppercase: true, tracking: thr ? 0.3 : 0.08, align: 'center', color: accT }) : null;
        var bill = billing(0, W - 2 * M, M, soft);
        if (thr) {
          /* Tagline high on the page, title low. */
          if (tag) { tag.y = (nr ? nr.y + nr.h + 4 * u : top); }
          stackUp([title, rule, bill, date], H - bottom, [0, 3 * u, 3 * u, 2.4 * u]);
          L.push(title); L.push(rule); L.push(bill); if (date) L.push(date); if (tag) L.push(tag);
        } else {
          stackUp([tag, title, date, bill], H - bottom, [2 * u, 1.6 * u, 2.4 * u, 2 * u]);
          [tag, title, date, bill].forEach(function (l) { if (l) L.push(l); });
        }
        /* Without a photo the text area is the solid dark base; make sure the slot ends above it. */
        if (!v.photo) {
          var topText = Math.min.apply(null, L.filter(function (l) { return l.type === 'text' && l.id.indexOf('starring') !== 0 && l.id.indexOf('tagline') !== 0; }).map(function (l) { return l.y; }));
          var slot = L[0];
          var slotTop = nr ? nr.y + nr.h + 3 * u : top;
          if (thr && tag) slotTop = tag.y + tag.h + 3 * u;
          slot.y = slotTop; slot.x = M; slot.w = W - 2 * M; slot.h = Math.max(10 * u, topText - 3 * u - slotTop);
        }
      } else if (style === 'indie') {
        var paper = '#EFE9DE', ink = '#1E1B18', accI = C.ensure(v.accent || '#B5462B', paper, 4.5);
        page = env.page(paper);
        var y = top;
        var n2 = namesRow(y, W - 2 * M, M, ink, 'Oswald', 2.9 * u);
        if (n2) { L.push(n2); y = n2.y + n2.h + 3 * u; }
        var tl = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: 0, w: W - 2 * M, font: 'Playfair Display', weight: 700, italic: true, size: 12 * u, min: 5 * u, maxLines: 3, lineHeight: 1.0, align: 'center', color: ink, balance: true });
        var tg = v.tagline ? env.text({ id: 'tagline', name: 'Tagline', text: v.tagline, x: M + 4 * u, y: 0, w: W - 2 * M - 8 * u, font: 'Playfair Display', weight: 400, italic: true, size: 3.8 * u, min: 2 * u, maxLines: 2, align: 'center', color: accI, balance: true }) : null;
        var dt = v.date ? env.text({ id: 'date', name: 'Date line', text: v.date, x: M, y: 0, w: W - 2 * M, font: 'Oswald', weight: 700, size: 3.2 * u, min: 1.8 * u, maxLines: 1, uppercase: true, tracking: 0.24, align: 'center', color: ink }) : null;
        var bl = billing(0, W - 2 * M, M, '#4A443D');
        var footTop = stackUp([tl, tg, bl, dt], H - bottom, [0, 2 * u, 3 * u, 2 * u]);
        var phY = y, phH = footTop - 4 * u - phY;
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: M, y: phY, w: W - 2 * M, h: Math.max(12 * u, phH), label: 'Add your photo', adjust: { warmth: 8, fade: 10, saturation: -10, grain: 10 } }));
        L.push(env.rect({ id: 'photo-rule', name: 'Rule', x: M, y: phY + Math.max(12 * u, phH) + 1.6 * u, w: W - 2 * M, h: Math.max(2, 0.25 * u), fill: ink }));
        [tl, tg, bl, dt].forEach(function (l) { if (l) L.push(l); });
      } else if (style === 'retro') {
        var base = v.accent || '#E36A2E';
        var cream = '#F6E7C8', brown = '#3B2416';
        page = env.page(cream);
        var bands = [C.shade(base, 0.35), base, C.tint(base, 0.35)];
        var t3 = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: 0, w: W - 2 * M, font: 'Abril Fatface', weight: 400, size: 11 * u, min: 4.5 * u, maxLines: 2, lineHeight: 1.0, align: 'center', color: brown, balance: true });
        var g3 = v.tagline ? env.text({ id: 'tagline', name: 'Tagline', text: v.tagline, x: M, y: 0, w: W - 2 * M, font: 'Righteous', weight: 400, size: 3.4 * u, min: 1.8 * u, maxLines: 2, align: 'center', color: C.ensure(C.shade(base, 0.2), cream, 4.5), balance: true }) : null;
        var n3 = namesRow(0, W - 2 * M, M, brown, 'Oswald', 2.8 * u);
        var d3 = v.date ? env.text({ id: 'date', name: 'Date line', text: v.date, x: M, y: 0, w: W - 2 * M, font: 'Righteous', weight: 400, size: 3.6 * u, min: 1.8 * u, maxLines: 1, uppercase: true, tracking: 0.12, align: 'center', color: brown }) : null;
        var b3 = billing(0, W - 2 * M, M, '#5A4130');
        var list3 = [g3, t3, n3, b3, d3];
        /* Type first, from the bottom up; the sunburst and the round photo take what is left above it. */
        var textTop = stackUp(list3, H - bottom, [1.6 * u, 2 * u, 2 * u, 1.6 * u, 0]);
        var panelY = textTop - 1.5 * u;
        var r = Math.min(W * 0.46, (panelY - 3 * u - top) / 2);
        var cy = panelY - 3 * u - r;
        bands.forEach(function (c, i) {
          var rr = r + (bands.length - i) * 5 * u;
          L.push(env.ellipse({ id: 'band', name: 'Band', x: W / 2 - rr, y: cy - rr, w: rr * 2, h: rr * 2, fill: c }));
        });
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W / 2 - r, y: cy - r, w: r * 2, h: r * 2, mask: 'ellipse', label: 'Add your photo', adjust: { warmth: 18, fade: 14, saturation: -6, grain: 14 } }));
        L.push(env.rect({ id: 'panel', name: 'Panel', x: 0, y: panelY, w: W, h: H - panelY, fill: cream }));
        list3.forEach(function (l) { if (l) L.push(l); });
      } else {
        var bgc = v.accent || '#D7381F';
        for (var g = 0; g < 10 && C.contrast(C.readable(bgc, ['#111111', '#FFFFFF']), bgc) < 4.6; g++) bgc = C.shade(bgc, 0.08);
        page = env.page(bgc);
        var ink2 = C.readable(bgc, ['#111111', '#FFFFFF']);
        var stripH = H * (env.tall ? 0.3 : 0.32);
        var sy = H * (env.tall ? 0.24 : 0.12);
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: sy, w: W, h: stripH, label: 'Add your photo', adjust: { saturation: -100, contrast: 18 }, blend: 'source-over' }));
        var gx = M, gw = W - 2 * M;
        var t4 = env.text({ id: 'title', name: 'Title', text: v.title, x: gx, y: sy + stripH + 4 * u, w: gw, font: 'Archivo Black', weight: 400, size: 13 * u, min: 5 * u, maxLines: 3, lineHeight: 0.95, tracking: -0.03, color: ink2 });
        L.push(t4);
        var col = (gw - 4 * u) / 2;
        var yy = t4.y + t4.h + 4 * u;
        L.push(env.rect({ id: 'rule', name: 'Rule', x: gx, y: yy - 2 * u, w: gw, h: Math.max(2, 0.35 * u), fill: ink2 }));
        var leftCol = [], rightCol = [];
        if (v.tagline) leftCol.push(env.text({ id: 'tagline', name: 'Tagline', text: v.tagline, x: gx, y: 0, w: col, font: 'Inter', weight: 700, size: 3.4 * u, min: 1.8 * u, maxLines: 4, color: ink2 }));
        if (v.date) leftCol.push(env.text({ id: 'date', name: 'Date line', text: v.date, x: gx, y: 0, w: col, font: 'Inter', weight: 400, size: 3.4 * u, min: 1.8 * u, maxLines: 2, color: ink2 }));
        if (names.length) rightCol.push(env.text({ id: 'starring', name: 'Starring', text: names.join('\n'), x: gx + col + 4 * u, y: 0, w: col, font: 'Inter', weight: 700, size: 3.1 * u, min: 1.6 * u, maxLines: 8, lineHeight: 1.25, color: ink2 }));
        rightCol.push(env.text({ id: 'credits', name: 'Credits block', text: block, x: gx + col + 4 * u, y: 0, w: col, font: 'Inter', weight: 400, size: 2.2 * u, min: 1.3 * u, maxLines: 8, lineHeight: 1.3, color: ink2 }));
        var maxY = H - bottom;
        function place(colList) {
          var y2 = yy;
          colList.forEach(function (l) { l.y = y2; y2 += l.h + 2 * u; });
          return y2;
        }
        var e1 = place(leftCol), e2 = place(rightCol);
        var over = Math.max(e1, e2) - 2 * u - maxY;
        if (over > 0) {
          /* Push the whole block up into the strip's margin rather than off the page. */
          var lift4 = Math.min(over, sy - top);
          L.forEach(function (l) { l.y -= lift4; }); leftCol.concat(rightCol).forEach(function (l) { l.y -= lift4; });
        }
        L = L.concat(leftCol, rightCol);
      }
      page.layers = L;
      return { name: 'Poster — ' + v.title, pages: [page] };
  }
})();
