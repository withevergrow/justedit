/* Quick maker: album cover (V3, styles widened in the gallery pass). Square, at social size or 3000 × 3000 for a release.
   The five first styles keep their own code (legacy); every other style is data for one composer (LOOKS below):
   a background, a photo placement and grade, decorations, and stacks of type that shrink together to fit their box.
   The optional sticker is a generic round sticker drawn from shapes with the person's own words; it copies no real
   label's mark, and no look copies a real record, label or artist. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  /* ---------- Looks: luxury (art-direction showpieces) first, then the established genres ---------- */
  var BW = { saturation: -100, contrast: 14, grain: 8 };
  var LOOKS = {
    /* Luxury */
    monograph: { name: 'Noir monograph', group: 'luxury', bg: '#0E0E0E', ink: '#F4F0E8', sub: '#B9B1A4',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 20, grain: 7, vignette: 0.3, black: 6 }, scrim: 'both', scrimColor: '#0A0A0A' },
      stacks: [
        { box: [8, 5, 84, 10], valign: 'top', align: 'center', on: 'photo', items: [{ k: 'artist', font: 'Inter', weight: 500, size: 2.1, min: 1.4, upper: true, track: 0.46, color: 'ink' }] },
        { box: [8, 62, 84, 32], valign: 'bottom', align: 'center', on: 'photo', items: [
          { k: 'title', font: 'Bodoni Moda', weight: 400, italic: true, size: 9, min: 4, lh: 1.02, maxLines: 2 },
          { k: 'rule', w: 6, h: 0.12, color: 'sub', gap: 2.4 },
          { k: 'note', font: 'Inter', weight: 500, size: 1.7, min: 1.2, upper: true, track: 0.34, color: 'sub', gap: 2 }] }] },
    maison: { name: 'Maison ivory', group: 'luxury', bg: '#F1EBE0', ink: '#2A2520', sub: '#7D6544', acc: '#B0925E',
      photo: { mode: 'box', box: [17, 13, 66, 56], adjust: { saturation: -18, warmth: 6, fade: 6, grain: 4 } },
      deco: [{ t: 'frame', inset: 3.2, width: 0.14, color: 'acc' }],
      stacks: [{ box: [10, 73, 80, 21], valign: 'middle', align: 'center', items: [
        { k: 'artist', font: 'Cinzel', weight: 500, size: 2.5, min: 1.5, upper: true, track: 0.32 },
        { k: 'title', font: 'Cormorant Garamond', weight: 500, italic: true, size: 6.6, min: 3.2, lh: 1.0, maxLines: 2, gap: 1.2 },
        { k: 'note', font: 'Inter', weight: 500, size: 1.5, min: 1.1, upper: true, track: 0.36, color: 'sub', gap: 1.6 }] }] },
    atelier: { name: 'Atelier black', group: 'luxury', bg: '#0B0A09', ink: '#ECE5D6', sub: '#C9AA6B',
      photo: { mode: 'box', box: [31, 15, 38, 38], adjust: { saturation: -100, contrast: 10, warmth: 10, grain: 5 } },
      stacks: [{ box: [12, 60, 76, 32], valign: 'top', align: 'center', items: [
        { k: 'title', font: 'Italiana', weight: 400, size: 7, min: 3.4, upper: true, track: 0.14, lh: 1.08, maxLines: 2 },
        { k: 'rule', w: 10, h: 0.12, color: 'sub', gap: 3 },
        { k: 'artist', font: 'Inter', weight: 500, size: 1.8, min: 1.2, upper: true, track: 0.52, color: 'sub', gap: 3 },
        { k: 'note', font: 'Inter', weight: 400, size: 1.5, min: 1.1, upper: true, track: 0.32, color: 'sub', gap: 1.4 }] }] },
    velvet: { name: 'Velvet room', group: 'luxury', bg: '#3A0E13', ink: '#F5E8DA', sub: '#DDB592',
      photo: { mode: 'arch', box: [50, 9, 42, 74], adjust: { warmth: 12, contrast: 8, saturation: -12, fade: 4, vignette: 0.2 } },
      stacks: [
        { box: [8, 9, 38, 12], valign: 'top', align: 'left', items: [{ k: 'artist', font: 'Inter', weight: 600, size: 1.9, min: 1.3, upper: true, track: 0.36, color: 'sub' }] },
        { box: [8, 40, 40, 52], valign: 'bottom', align: 'left', items: [
          { k: 'title', font: 'Playfair Display', weight: 400, italic: true, size: 8.6, min: 3.6, lh: 1.0, maxLines: 4 },
          { k: 'note', font: 'Inter', weight: 500, size: 1.6, min: 1.1, upper: true, track: 0.3, color: 'sub', gap: 2.4 }] }] },
    gallery: { name: 'Gallery label', group: 'luxury', bg: '#F3F1EC', ink: '#141414', sub: '#5C5A55',
      photo: { mode: 'box', box: [8, 8, 84, 66], adjust: { contrast: 4, saturation: -6 } },
      deco: [{ t: 'line', box: [8, 78.6, 84, 0], width: 0.1, color: 'ink' }],
      stacks: [
        { box: [8, 81, 56, 13], valign: 'top', align: 'left', items: [
          { k: 'artist', font: 'Inter', weight: 700, size: 2.4, min: 1.4, maxLines: 1 },
          { k: 'title', font: 'Inter', weight: 400, italic: true, size: 2.4, min: 1.4, maxLines: 2, gap: 0.4 }] },
        { box: [66, 81, 26, 13], valign: 'top', align: 'right', items: [{ k: 'note', font: 'Inter', weight: 400, size: 1.7, min: 1.1, maxLines: 2, color: 'sub' }] }] },
    couture: { name: 'Couture', group: 'luxury', stickerAt: [86, 72, 13], bg: '#121212', ink: '#FFFFFF', sub: '#E6E1D8',
      photo: { mode: 'full', adjust: { contrast: 8, saturation: -14, warmth: 4, fade: 4, splitShadowHue: 210, splitShadowAmount: 10 }, scrim: 'top', scrimColor: '#0C0C0C', scrimSize: 0.4 },
      stacks: [
        { box: [5, 4, 90, 22], valign: 'top', align: 'center', on: 'photo', items: [{ k: 'title', font: 'Bodoni Moda', weight: 700, size: 15, min: 5, lh: 0.92, track: -0.02, upper: true, maxLines: 2 }] },
        { box: [10, 86, 80, 10], valign: 'bottom', align: 'center', on: 'photo', shade: true, items: [
          { k: 'artist', font: 'Inter', weight: 500, size: 1.9, min: 1.2, upper: true, track: 0.42 },
          { k: 'note', font: 'Inter', weight: 400, size: 1.5, min: 1.1, upper: true, track: 0.3, color: 'sub', gap: 1 }] }] },
    obsidian: { name: 'Obsidian', group: 'luxury', bg: '#0A0B0D', ink: '#EFE8DA', sub: '#C4B79E',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 16, exposure: -0.1, grain: 6 }, tone: { color: '#7D93AD', blend: 'multiply' }, scrim: 'full', scrimColor: '#08090B', scrimAlpha: 0.18 },
      deco: [{ t: 'frame', inset: 4, width: 0.12, color: 'rgba(239,232,218,0.6)' }],
      stacks: [{ box: [14, 38, 72, 26], valign: 'middle', align: 'center', on: 'photo', items: [
        { k: 'artist', font: 'Cormorant Garamond', weight: 600, size: 2.8, min: 1.6, upper: true, track: 0.38 },
        { k: 'rule', w: 5, h: 0.12, color: 'sub', gap: 2.4 },
        { k: 'title', font: 'Cormorant Garamond', weight: 400, italic: true, size: 6, min: 3, lh: 1.04, maxLines: 2, gap: 2.4 },
        { k: 'note', font: 'Inter', weight: 500, size: 1.5, min: 1.1, upper: true, track: 0.34, color: 'sub', gap: 2.2 }] }] },
    ivory: { name: 'Ivory serif', group: 'luxury', stickerAt: [86, 46, 13], bg: '#F6F1E7', ink: '#191613', sub: '#6E6253',
      photo: { mode: 'circle', box: [63, 7, 30, 30], adjust: { saturation: -30, warmth: 6, contrast: 6 } },
      stacks: [
        { box: [7, 8, 52, 20], valign: 'top', align: 'left', items: [
          { k: 'artist', font: 'Inter', weight: 600, size: 1.9, min: 1.2, upper: true, track: 0.34 },
          { k: 'note', font: 'Inter', weight: 400, size: 1.6, min: 1.1, upper: true, track: 0.28, color: 'sub', gap: 1.2 }] },
        { box: [7, 42, 86, 51], valign: 'bottom', align: 'left', items: [{ k: 'title', font: 'Gloock', weight: 400, size: 15, min: 5, lh: 0.94, track: -0.02, maxLines: 4 }] }] },
    champagne: { name: 'Champagne', group: 'luxury', bg: { type: 'gradient', kind: 'linear', angle: 160, colors: ['#EEE3CF', '#D3BD98'] }, solid: '#E1D0B4', ink: '#24190F', sub: '#5A4428',
      photo: { mode: 'box', box: [11, 10, 78, 60], adjust: { warmth: 12, fade: 10, saturation: -24, contrast: 4, splitHighlightHue: 40, splitHighlightAmount: 14 } },
      stacks: [{ box: [10, 74, 80, 20], valign: 'middle', align: 'center', items: [
        { k: 'title', font: 'Marcellus', weight: 400, size: 5.4, min: 2.8, upper: true, track: 0.18, lh: 1.1, maxLines: 2 },
        { k: 'artist', font: 'Inter', weight: 500, size: 1.8, min: 1.2, upper: true, track: 0.46, color: 'sub', gap: 1.8 },
        { k: 'note', font: 'Cormorant Garamond', weight: 500, italic: true, size: 2.4, min: 1.4, color: 'sub', gap: 0.8 }] }] },
    nocturne: { name: 'Nocturne', group: 'luxury', bg: '#0C1323', ink: '#EEE7D7', sub: '#C9AB6A',
      photo: { mode: 'circle', box: [23, 11, 54, 54], adjust: { saturation: -40, contrast: 10, exposure: -0.04, splitShadowHue: 220, splitShadowAmount: 16 } },
      deco: [{ t: 'ring', box: [21, 9, 58, 58], width: 0.12, color: 'sub' }],
      stacks: [{ box: [10, 71, 80, 23], valign: 'middle', align: 'center', items: [
        { k: 'title', font: 'Italiana', weight: 400, size: 6, min: 3, upper: true, track: 0.12, lh: 1.08, maxLines: 2 },
        { k: 'artist', font: 'Inter', weight: 500, size: 1.7, min: 1.2, upper: true, track: 0.5, color: 'sub', gap: 2 },
        { k: 'note', font: 'Inter', weight: 400, size: 1.4, min: 1.1, upper: true, track: 0.3, color: 'sub', gap: 1.2 }] }] },

    /* Established genres */
    neon: { name: 'Neon night', bg: '#07060B', ink: '#FF5AD9', sub: '#8AF4FF', glow: true,
      photo: { mode: 'full', adjust: { contrast: 22, saturation: 12, exposure: -0.06 }, tone: { color: '#8E5BEF', blend: 'multiply' }, scrim: 'bottom', scrimColor: '#07060B', scrimSize: 0.55 },
      stacks: [{ box: [6, 56, 88, 38], valign: 'bottom', align: 'center', on: 'photo', items: [
        { k: 'title', font: 'Monoton', weight: 400, size: 9, min: 3.6, lh: 1.1, maxLines: 2, upper: true },
        { k: 'artist', font: 'Syne', weight: 700, size: 2.8, min: 1.6, upper: true, track: 0.22, color: 'sub', gap: 2.4 },
        { k: 'note', font: 'Syne', weight: 500, size: 1.7, min: 1.2, upper: true, track: 0.2, color: 'sub', gap: 1.2 }] }] },
    swiss: { name: 'Swiss grid', bg: '#F1EFEA', ink: '#111111', sub: '#E2231A', acc: '#E2231A',
      photo: { mode: 'box', box: [6, 44, 56, 50], adjust: { saturation: -100, contrast: 18 } },
      deco: [{ t: 'circle', box: [66, 50, 28, 28], fill: 'acc' }, { t: 'line', box: [6, 40, 88, 0], width: 0.5, color: 'ink' }],
      stacks: [
        { box: [6, 6, 88, 32], valign: 'bottom', align: 'left', items: [{ k: 'title', font: 'Inter Tight', weight: 800, size: 11, min: 4, lh: 0.9, track: -0.045, maxLines: 3 }] },
        { box: [66, 82, 28, 12], valign: 'bottom', align: 'left', items: [
          { k: 'artist', font: 'Inter Tight', weight: 700, size: 2.4, min: 1.4, maxLines: 2 },
          { k: 'note', font: 'Inter Tight', weight: 400, size: 1.8, min: 1.2, maxLines: 2, gap: 0.4 }] }] },
    grunge: { name: 'Grunge', bg: '#151412', ink: '#F4F1EA', sub: '#111111',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 48, grain: 34, exposure: -0.06, vignette: 0.35 }, scrim: 'bottom', scrimColor: '#0D0C0B', scrimSize: 0.5 },
      stacks: [{ box: [6, 54, 86, 40], valign: 'bottom', align: 'left', on: 'photo', items: [
        { k: 'title', font: 'Permanent Marker', weight: 400, size: 11, min: 4, lh: 1.0, maxLines: 3, rot: -3 },
        { k: 'artist', font: 'Special Elite', weight: 400, size: 3, min: 1.8, maxLines: 1, color: '#151412', bgFill: '#EDE7DA', gap: 2.4, rot: 2 },
        { k: 'note', font: 'Special Elite', weight: 400, size: 1.9, min: 1.3, maxLines: 1, gap: 1.6 }] }] },
    jazz: { name: 'Jazz label', bg: '#0E5C8A', ink: '#FFFFFF', sub: '#F4C95D', accentIs: 'bg',
      photo: { mode: 'box', box: [0, 0, 100, 60], adjust: { saturation: -100, contrast: 24, grain: 10 }, tone: { color: 'bgtint', blend: 'multiply' } },
      deco: [{ t: 'rect', box: [6, 64, 1.2, 30], fill: 'sub' }],
      stacks: [{ box: [10, 64, 84, 30], valign: 'top', align: 'left', items: [
        { k: 'artist', font: 'Oswald', weight: 400, size: 3.4, min: 1.8, upper: true, track: 0.12, color: 'sub', maxLines: 1 },
        { k: 'title', font: 'Oswald', weight: 700, size: 10, min: 4, upper: true, lh: 0.92, maxLines: 2, gap: 0.6 },
        { k: 'note', font: 'Oswald', weight: 400, size: 2, min: 1.3, upper: true, track: 0.16, color: 'sub', gap: 1.4 }] }] },
    vapor: { name: 'Vaporwave', bg: { type: 'gradient', kind: 'linear', angle: 180, colors: ['#FF7FD0', '#8B6CFF', '#2AD4FF'] }, ink: '#FFFFFF', sub: '#FFFFFF',
      deco: [{ t: 'sun', box: [26, 8, 48, 48], colors: ['#FFE36E', '#FF5FA8'] }, { t: 'grid', box: [0, 66, 100, 34], color: 'rgba(255,255,255,0.75)' }],
      photo: { mode: 'box', box: [22, 22, 56, 40], adjust: { saturation: 18, contrast: 6, hue: -8 }, border: { width: 0.9, color: '#FFFFFF' } },
      stacks: [{ box: [6, 66, 88, 26], valign: 'middle', align: 'center', on: 'photo', items: [
        { k: 'title', font: 'Audiowide', weight: 400, size: 7, min: 3, upper: true, lh: 1.02, maxLines: 2, glow: '#6E2BD9' },
        { k: 'artist', font: 'VT323', weight: 400, size: 4, min: 2.2, upper: true, track: 0.12, gap: 1, glow: '#6E2BD9' }] }] },
    hiphop: { name: 'Gold standard', bg: '#0B0B0B', ink: '#FFFFFF', sub: '#E9C46A',
      photo: { mode: 'full', adjust: { contrast: 26, saturation: -22, exposure: -0.04, vignette: 0.3 }, scrim: 'both', scrimColor: '#090909', scrimSize: 0.5 },
      stacks: [
        { box: [6, 6, 88, 12], valign: 'top', align: 'left', on: 'photo', items: [{ k: 'artist', font: 'Inter', weight: 800, size: 3.2, min: 1.8, upper: true, track: 0.04, maxLines: 1 }] },
        { box: [5, 58, 90, 37], valign: 'bottom', align: 'left', on: 'photo', items: [
          { k: 'title', font: 'Anton', weight: 400, size: 17, min: 5, lh: 0.88, upper: true, maxLines: 3, color: 'sub' },
          { k: 'note', font: 'Inter', weight: 700, size: 1.8, min: 1.2, upper: true, track: 0.2, gap: 1.6 }] }] },
    lofi: { name: 'Lo-fi tape', bg: '#E8DBC7', ink: '#33251B', sub: '#6B5240',
      photo: { mode: 'box', box: [10, 9, 80, 60], radius: 2.2, adjust: { warmth: 22, fade: 20, grain: 22, saturation: -12, vignette: 0.2 } },
      stacks: [{ box: [10, 72, 80, 22], valign: 'middle', align: 'center', items: [
        { k: 'title', font: 'Caveat', weight: 700, size: 9, min: 4, lh: 1.0, maxLines: 2 },
        { k: 'artist', font: 'Space Mono', weight: 400, size: 2.2, min: 1.4, upper: true, track: 0.1, color: 'sub', gap: 0.8 },
        { k: 'note', font: 'Space Mono', weight: 400, size: 1.7, min: 1.2, color: 'sub', gap: 0.6 }] }] },
    minimal: { name: 'Minimal white', bg: '#FFFFFF', ink: '#111111', sub: '#5E5E5E',
      photo: { mode: 'box', box: [28, 28, 44, 44], adjust: { contrast: 4 } },
      stacks: [
        { box: [6, 6, 60, 14], valign: 'top', align: 'left', items: [{ k: 'artist', font: 'Inter', weight: 500, size: 1.9, min: 1.2, upper: true, track: 0.28, maxLines: 2 }] },
        { box: [34, 82, 60, 12], valign: 'bottom', align: 'right', items: [
          { k: 'title', font: 'Inter', weight: 400, size: 1.9, min: 1.2, maxLines: 2 },
          { k: 'note', font: 'Inter', weight: 400, size: 1.6, min: 1.1, color: 'sub', gap: 0.4 }] }] },
    sunburst: { name: 'Seventies sun', bg: '#F4E3C1', ink: '#6E3418', sub: '#B2481F',
      deco: [{ t: 'stripes', box: [0, 62, 100, 14], colors: ['#7A3B1E', '#C8501F', '#EE8A26', '#F5B940'] }],
      photo: { mode: 'circle', box: [27, 6, 46, 46], adjust: { warmth: 22, fade: 12, saturation: -4, grain: 12 } },
      stacks: [
        { box: [6, 52.5, 88, 9], valign: 'middle', align: 'center', items: [{ k: 'artist', font: 'Righteous', weight: 400, size: 3.4, min: 1.8, upper: true, track: 0.08, maxLines: 1, color: 'sub' }] },
        { box: [6, 78, 88, 17], valign: 'middle', align: 'center', items: [
          { k: 'title', font: 'Shrikhand', weight: 400, size: 7.4, min: 3.4, lh: 1.02, maxLines: 2 },
          { k: 'note', font: 'Righteous', weight: 400, size: 1.9, min: 1.3, upper: true, track: 0.12, color: 'sub', gap: 0.6 }] }] },
    synth: { name: 'Synthwave', bg: { type: 'gradient', kind: 'linear', angle: 180, colors: ['#0E0221', '#2A0845', '#5B0E60'] }, ink: '#FFE3F8', sub: '#6CF2FF',
      deco: [{ t: 'sun', box: [22, 12, 56, 56], colors: ['#FFD34E', '#FF2E88'] }, { t: 'grid', box: [0, 62, 100, 38], color: 'rgba(255,70,200,0.8)' }],
      photo: { mode: 'box', box: [30, 20, 40, 40], mask: 'ellipse', adjust: { saturation: -100, contrast: 20 }, tone: { color: '#FF2E88', blend: 'multiply' }, opacity: 0.85 },
      stacks: [{ box: [6, 66, 88, 28], valign: 'middle', align: 'center', on: 'photo', items: [
        { k: 'title', font: 'Orbitron', weight: 900, size: 7.4, min: 3, upper: true, track: 0.06, lh: 1.04, maxLines: 2, glow: '#FF2E88' },
        { k: 'artist', font: 'Orbitron', weight: 500, size: 2.2, min: 1.4, upper: true, track: 0.4, color: 'sub', gap: 1.6, glow: '#1B0B3A' }] }] },
    folk: { name: 'Folk & roots', bg: '#E5D3B3', ink: '#33200F', sub: '#6E4B2A',
      photo: { mode: 'box', box: [13, 12, 74, 52], adjust: { saturation: -62, warmth: 26, fade: 14, grain: 16, vignette: 0.25 } },
      deco: [{ t: 'frame', inset: 4.5, width: 0.5, color: 'ink' }, { t: 'frame', inset: 5.6, width: 0.14, color: 'ink' }],
      stacks: [{ box: [12, 68, 76, 24], valign: 'middle', align: 'center', items: [
        { k: 'title', font: 'Rye', weight: 400, size: 6.4, min: 3, lh: 1.08, maxLines: 2 },
        { k: 'artist', font: 'Libre Baskerville', weight: 400, italic: true, size: 2.8, min: 1.6, color: 'sub', gap: 1.4 },
        { k: 'note', font: 'Libre Baskerville', weight: 700, size: 1.6, min: 1.2, upper: true, track: 0.24, color: 'sub', gap: 1 }] }] },
    techno: { name: 'Techno', bg: '#0C0C0C', ink: '#EDEDED', sub: '#8C8C8C',
      photo: { mode: 'box', box: [6, 34, 88, 30], adjust: { saturation: -100, contrast: 40, exposure: -0.05, grain: 12 } },
      deco: [{ t: 'line', box: [6, 30, 88, 0], width: 0.12, color: 'sub' }, { t: 'line', box: [6, 68, 88, 0], width: 0.12, color: 'sub' }],
      stacks: [
        { box: [6, 6, 88, 22], valign: 'top', align: 'left', items: [
          { k: 'artist', font: 'Space Mono', weight: 700, size: 2.2, min: 1.4, upper: true, track: 0.14, maxLines: 1 },
          { k: 'note', font: 'Space Mono', weight: 400, size: 1.8, min: 1.2, upper: true, track: 0.1, color: 'sub', gap: 0.6 }] },
        { box: [6, 72, 88, 22], valign: 'bottom', align: 'left', items: [{ k: 'title', font: 'Space Grotesk', weight: 700, size: 8, min: 3.4, lh: 0.95, track: -0.03, maxLines: 2 }] }] },
    bubblegum: { name: 'Bubblegum pop', bg: '#FFD9EA', ink: '#C2185B', sub: '#7A1E4A', accentIs: 'bg',
      photo: { mode: 'box', box: [8, 8, 84, 58], radius: 5, adjust: { saturation: 14, contrast: 6, warmth: 4 } },
      stacks: [{ box: [8, 70, 84, 24], valign: 'middle', align: 'center', items: [
        { k: 'title', font: 'Fredoka', weight: 700, size: 10, min: 4, lh: 0.96, maxLines: 2 },
        { k: 'artist', font: 'Fredoka', weight: 500, size: 3, min: 1.7, color: 'sub', gap: 1 }] }] },
    metal: { name: 'Heavy metal', stickerAt: [86, 70, 13], bg: '#0A0A0A', ink: '#F0ECE4', sub: '#A9A39A',
      photo: { mode: 'full', adjust: { saturation: -100, contrast: 38, exposure: -0.14, grain: 18, vignette: 0.5 }, scrim: 'top', scrimColor: '#050505', scrimSize: 0.45 },
      stacks: [
        { box: [6, 5, 88, 28], valign: 'top', align: 'center', on: 'photo', items: [{ k: 'artist', font: 'UnifrakturMaguntia', weight: 400, size: 11, min: 4, lh: 1.0, maxLines: 2, glow: '#000000' }] },
        { box: [8, 84, 84, 11], valign: 'bottom', align: 'center', on: 'photo', shade: true, items: [
          { k: 'title', font: 'Cinzel', weight: 700, size: 3.4, min: 1.8, upper: true, track: 0.26, maxLines: 2 },
          { k: 'note', font: 'Cinzel', weight: 400, size: 1.6, min: 1.1, upper: true, track: 0.3, color: 'sub', gap: 0.6 }] }] },
    soul: { name: 'Soul revue', bg: '#F2C14E', ink: '#2A1A0E', sub: '#5C2E12', accentIs: 'bg',
      photo: { mode: 'box', box: [0, 0, 100, 62], adjust: { saturation: -100, contrast: 22, grain: 10 }, tone: { color: '#E89A6F', blend: 'multiply' } },
      stacks: [{ box: [6, 65, 88, 30], valign: 'middle', align: 'left', items: [
        { k: 'artist', font: 'Oswald', weight: 500, size: 3.2, min: 1.8, upper: true, track: 0.14, color: 'sub', maxLines: 1 },
        { k: 'title', font: 'Abril Fatface', weight: 400, size: 9.4, min: 3.8, lh: 0.98, maxLines: 2, gap: 0.4 },
        { k: 'note', font: 'Oswald', weight: 400, size: 1.9, min: 1.3, upper: true, track: 0.16, color: 'sub', gap: 1 }] }] },
    pastel: { name: 'Pastel pop', bg: { type: 'gradient', kind: 'linear', angle: 135, colors: ['#FDE1F2', '#DCE8FF', '#E3FFF1'] }, solid: '#E5E8F6', ink: '#1C1442', sub: '#4A3F7A',
      photo: { mode: 'box', box: [9, 9, 82, 66], radius: 3, adjust: { saturation: -6, fade: 8, exposure: 0.04 } },
      stacks: [{ box: [9, 78, 82, 16], valign: 'middle', align: 'left', items: [
        { k: 'title', font: 'Unbounded', weight: 800, size: 6.4, min: 2.8, lh: 0.98, maxLines: 2 },
        { k: 'artist', font: 'Unbounded', weight: 400, size: 2, min: 1.3, color: 'sub', gap: 1 }] }] },
    bauhaus: { name: 'Bauhaus', bg: '#EFE6D2', ink: '#161412', sub: '#161412',
      deco: [{ t: 'circle', box: [48, 6, 46, 46], fill: '#D2372B' }, { t: 'rect', box: [6, 30, 30, 30], fill: '#1F4E9A' }, { t: 'tri', box: [56, 56, 38, 32], fill: '#F2B631' }],
      photo: { mode: 'circle', box: [57, 15, 28, 28], adjust: { saturation: -100, contrast: 20 } },
      stacks: [
        { box: [6, 6, 38, 22], valign: 'top', align: 'left', items: [{ k: 'artist', font: 'Josefin Sans', weight: 700, size: 3, min: 1.6, upper: true, track: 0.14, maxLines: 3 }] },
        { box: [6, 64, 48, 30], valign: 'bottom', align: 'left', items: [
          { k: 'title', font: 'Josefin Sans', weight: 700, size: 7.4, min: 3, upper: true, lh: 0.96, maxLines: 3 },
          { k: 'note', font: 'Josefin Sans', weight: 400, size: 1.8, min: 1.2, upper: true, track: 0.14, gap: 1 }] }] },
    ambient: { name: 'Ambient haze', bg: '#B8C3C9', ink: '#FFFFFF', sub: '#F2F4F5',
      photo: { mode: 'full', adjust: { blur: 6, fade: 26, saturation: -30, exposure: 0.08, contrast: -12 }, scrim: 'full', scrimColor: '#55636C', scrimAlpha: 0.22 },
      stacks: [{ box: [10, 40, 80, 22], valign: 'middle', align: 'center', on: 'photo', items: [
        { k: 'title', font: 'Jost', weight: 300, size: 5.6, min: 2.6, track: 0.3, lh: 1.15, maxLines: 2, lower: true, glow: 'rgba(40,52,60,0.5)' },
        { k: 'artist', font: 'Jost', weight: 400, size: 1.8, min: 1.2, upper: true, track: 0.5, color: 'sub', gap: 2.2, glow: 'rgba(40,52,60,0.5)' }] }] },
    mixtape: { name: 'Mixtape', bg: '#1B1B1B', ink: '#151515', sub: '#3F3A33',
      photo: { mode: 'box', box: [8, 8, 84, 42], adjust: { warmth: 12, fade: 14, grain: 18, saturation: -8 } },
      deco: [{ t: 'rect', box: [8, 54, 84, 38], fill: '#F2EADB', radius: 1.4, name: 'Tape label' }, { t: 'ruled', box: [12, 64, 76, 24], color: 'rgba(60,90,140,0.35)' }, { t: 'rect', box: [8, 54, 84, 5], fill: '#E0533D' }],
      stacks: [{ box: [12, 61, 76, 28], valign: 'top', align: 'left', on: '#F2EADB', items: [
        { k: 'title', font: 'Permanent Marker', weight: 400, size: 7.4, min: 2.6, lh: 1.08, maxLines: 2 },
        { k: 'artist', font: 'Special Elite', weight: 400, size: 2.8, min: 1.6, color: 'sub', gap: 1.2 },
        { k: 'note', font: 'Special Elite', weight: 400, size: 1.9, min: 1.2, color: 'sub', gap: 0.6 }] }] }
  };
  var ORDER = ['monograph', 'maison', 'atelier', 'velvet', 'gallery', 'couture', 'obsidian', 'ivory', 'champagne', 'nocturne',
    'neon', 'swiss', 'grunge', 'jazz', 'vapor', 'hiphop', 'lofi', 'minimal', 'sunburst', 'synth', 'folk', 'techno', 'bubblegum', 'metal', 'soul', 'pastel', 'bauhaus', 'ambient', 'mixtape'];

  /* ---------- The composer ---------- */
  function compose(S, v, env) {
    var W = env.W, H = env.H, C = env.color, u = W / 100;
    var bg = S.bg, ink = S.ink, sub = S.sub || S.ink, acc = S.acc || sub;
    if (v.accent) {
      if (S.accentIs === 'bg') {
        bg = v.accent;
        ink = C.readable(bg, [S.ink, '#111111', '#FFFFFF']);
        sub = C.contrast(sub, bg) >= 4.5 ? sub : ink;
      } else acc = v.accent;
    }
    var solid = typeof bg === 'string' ? bg : (S.solid || '#808080');
    var page = env.page(bg), L = [];
    function P(b) { return { x: b[0] * u, y: b[1] * H / 100, w: b[2] * u, h: b[3] * H / 100 }; }
    function col(c, on) {
      var x = c === 'ink' ? ink : c === 'sub' ? sub : c === 'acc' ? acc : c === 'bg' ? solid : c === 'bgtint' ? C.tint(solid, 0.45) : (c || ink);
      return on ? C.ensure(x, on, 4.5) : x;
    }
    function decoLayer(d, i) {
      var b = P(d.box || [0, 0, 100, 100]), id = 'deco-' + (i + 1), name = d.name || 'Decoration';
      var fill = d.fill ? col(d.fill) : null, color = d.color ? (/^(ink|sub|acc|bg)$/.test(d.color) ? col(d.color) : d.color) : ink;
      var lw = Math.max(1, (d.width || 0.15) * u);
      if (d.t === 'frame') { var ins = d.inset * u; return env.rect({ id: id, name: 'Frame', x: ins, y: ins, w: W - 2 * ins, h: H - 2 * ins, fill: { type: 'none' }, stroke: { width: lw, color: color } }); }
      if (d.t === 'line') return env.rect({ id: id, name: 'Rule', x: b.x, y: b.y, w: b.w, h: lw, fill: color });
      if (d.t === 'rect') return env.rect({ id: id, name: name, x: b.x, y: b.y, w: b.w, h: b.h, fill: fill || color, radius: d.radius ? d.radius * u : 0 });
      if (d.t === 'circle') return env.ellipse({ id: id, name: 'Circle', x: b.x, y: b.y, w: b.w, h: b.h, fill: fill || color });
      if (d.t === 'ring') return env.ellipse({ id: id, name: 'Ring', x: b.x, y: b.y, w: b.w, h: b.h, fill: { type: 'none' }, stroke: { width: lw, color: color } });
      var bw = Math.round(b.w), bh = Math.round(b.h), m = '';
      if (d.t === 'tri') m = '<polygon points="0,' + bh + ' ' + (bw / 2) + ',0 ' + bw + ',' + bh + '" fill="' + fill + '"/>';
      else if (d.t === 'stripes') { var sh = bh / d.colors.length; d.colors.forEach(function (c, k) { m += '<rect x="0" y="' + (k * sh).toFixed(1) + '" width="' + bw + '" height="' + (sh + 0.5).toFixed(1) + '" fill="' + c + '"/>'; }); }
      else if (d.t === 'sun') {
        m = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + d.colors[0] + '"/><stop offset="1" stop-color="' + d.colors[1] + '"/></linearGradient></defs><circle cx="' + bw / 2 + '" cy="' + bh / 2 + '" r="' + bw / 2 + '" fill="url(#g)"/>';
        for (var s = 0; s < 6; s++) { var yy = bh * (0.56 + s * 0.075), hh = bh * (0.012 + s * 0.008); m += '<rect x="0" y="' + yy.toFixed(1) + '" width="' + bw + '" height="' + hh.toFixed(1) + '" fill="' + solidOf(S) + '"/>'; }
      } else if (d.t === 'grid') {
        var cx = bw / 2, n = 14;
        for (var g = 0; g <= n; g++) { var xx = (g / n) * bw * 2.4 - bw * 0.7; m += '<line x1="' + cx + '" y1="0" x2="' + xx.toFixed(1) + '" y2="' + bh + '" stroke="' + color + '" stroke-width="' + lw + '"/>'; }
        for (var r = 1; r <= 7; r++) { var ly = bh * Math.pow(r / 7, 1.8); m += '<line x1="0" y1="' + ly.toFixed(1) + '" x2="' + bw + '" y2="' + ly.toFixed(1) + '" stroke="' + color + '" stroke-width="' + lw + '"/>'; }
      } else if (d.t === 'ruled') { for (var q = 1; q <= 5; q++) { var qy = (q / 5) * bh - lw; m += '<rect x="0" y="' + qy.toFixed(1) + '" width="' + bw + '" height="' + lw + '" fill="' + color + '"/>'; } }
      return env.svg({ id: id, name: name, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + bw + ' ' + bh + '">' + m + '</svg>', x: b.x, y: b.y, w: bw, h: bh });
    }
    function solidOf(s) { return typeof s.bg === 'string' ? s.bg : (s.bg.colors ? s.bg.colors[1] || s.bg.colors[0] : '#000000'); }

    /* Decorations that sit under the photo */
    (S.deco || []).forEach(function (d, i) { if (!d.over) L.push(decoLayer(d, i)); });

    /* Photo */
    var ph = S.photo || { mode: 'full' }, pr = ph.mode === 'full' ? { x: 0, y: 0, w: W, h: H } : P(ph.box);
    var pspec = { id: 'photo', name: 'Photo', src: v.photo, x: pr.x, y: pr.y, w: pr.w, h: pr.h, label: 'Add your photo', adjust: ph.adjust || null, opacity: ph.opacity, radius: ph.radius ? ph.radius * u : 0 };
    if (ph.mode === 'circle' || ph.mask === 'ellipse') pspec.mask = 'ellipse';
    if (ph.mode === 'arch') pspec.maskPath = 'M0 ' + pr.h + 'L0 ' + (pr.w / 2) + 'A' + (pr.w / 2) + ' ' + (pr.w / 2) + ' 0 0 1 ' + pr.w + ' ' + (pr.w / 2) + 'L' + pr.w + ' ' + pr.h + 'Z';
    /* Without a photo, a full-bleed slot stays a quiet labelled slot in the cover's own colour. */
    if (!v.photo && ph.mode === 'full' && C.isDark(solid)) pspec.opacity = 0.16;
    if (ph.border) pspec.border = { width: ph.border.width * u, color: ph.border.color };
    L.push(env.photo(pspec));
    if (ph.tone && v.photo && ph.mode !== 'circle' && ph.mode !== 'arch' && !ph.mask) L.push(env.rect({ id: 'tone', name: 'Colour tone', x: pr.x, y: pr.y, w: pr.w, h: pr.h, fill: col(ph.tone.color), blend: ph.tone.blend || 'multiply' }));
    if (ph.scrim && v.photo) {
      var sc = ph.scrimColor || '#000000', ss = ph.scrimSize || 0.46;
      if (ph.scrim === 'full') L.push(env.rect({ id: 'scrim', name: 'Shade', x: pr.x, y: pr.y, w: pr.w, h: pr.h, fill: C.rgba(sc, v.photo ? (ph.scrimAlpha || 0.35) : 0.55) }));
      if (ph.scrim === 'bottom' || ph.scrim === 'both') L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: H * (1 - ss), w: W, h: H * ss, fill: { type: 'linear', angle: 90, colors: [C.rgba(sc, 0), C.rgba(sc, 0.6), C.rgba(sc, 0.9)] } }));
      if (ph.scrim === 'top' || ph.scrim === 'both') L.push(env.rect({ id: 'scrim-top', name: 'Shade', x: 0, y: 0, w: W, h: H * (ph.scrim === 'both' ? 0.3 : ss), fill: { type: 'linear', angle: 90, colors: [C.rgba(sc, 0.82), C.rgba(sc, 0.4), C.rgba(sc, 0)] } }));
    }
    (S.deco || []).forEach(function (d, i) { if (d.over) L.push(decoLayer(d, i)); });

    /* Type */
    (S.stacks || []).forEach(function (st, si) {
      var box = P(st.box);
      var on = st.on === 'photo' ? (v.photo ? null : solid) : (st.on && st.on.charAt(0) === '#' ? st.on : (typeof bg === 'string' ? bg : null));
      var items = st.items.filter(function (it) { return it.k === 'rule' || it.k === 'static' || v[it.k]; });
      if (!items.some(function (it) { return it.k !== 'rule'; })) return;
      function spec(it, k) {
        var txt = it.k === 'static' ? it.text : String(v[it.k]);
        if (it.lower) txt = txt.toLowerCase();
        return { text: txt, x: box.x, w: box.w, font: it.font, weight: it.weight || 400, italic: !!it.italic, size: it.size * u * k, min: (it.min || it.size * 0.5) * u * k, maxLines: it.maxLines || 3, lineHeight: it.lh || 1.15, uppercase: !!it.upper, tracking: it.track || 0, align: st.align || 'left', balance: st.align === 'center' };
      }
      function total(k) {
        var t = 0, first = true;
        items.forEach(function (it) {
          var g = first ? 0 : (it.gap || 1) * u * k;
          if (it.k === 'rule') { t += g + Math.max(1, it.h * u); first = false; return; }
          var f = env.fit(spec(it, k)); t += g + Math.ceil(f.height + 1) + (it.bgFill ? 1.2 * u * k : 0); first = false;
        });
        return t;
      }
      var k = 1;
      for (var tries = 0; tries < 8 && total(k) > box.h; tries++) k *= 0.88;
      var hTot = total(k);
      var y = st.valign === 'bottom' ? box.y + box.h - hTot : st.valign === 'middle' ? box.y + (box.h - hTot) / 2 : box.y;
      var first = true;
      items.forEach(function (it, ii) {
        if (!first) y += (it.gap || 1) * u * k;
        first = false;
        if (it.k === 'rule') {
          var rw = it.w * u, rx = st.align === 'center' ? box.x + (box.w - rw) / 2 : st.align === 'right' ? box.x + box.w - rw : box.x;
          L.push(env.rect({ id: 'rule-' + (si + 1), name: 'Rule', x: rx, y: y, w: rw, h: Math.max(1, it.h * u), fill: col(it.color || 'acc') }));
          y += Math.max(1, it.h * u);
          return;
        }
        var sp = spec(it, k);
        var under = it.bgFill || on;
        sp.id = it.k === 'static' ? 'words-' + (si + 1) + '-' + (ii + 1) : it.k;
        sp.name = it.k === 'artist' ? 'Artist' : it.k === 'title' ? 'Title' : it.k === 'note' ? 'Small print' : 'Words';
        sp.y = y + (it.bgFill ? 0.6 * u * k : 0);
        sp.color = col(it.color || 'ink', under);
        if (it.bgFill) { sp.background = { color: it.bgFill, padding: 0.6 * u * k }; sp.x = box.x + 0.6 * u * k; sp.w = box.w - 1.2 * u * k; }
        if (it.rot) sp.rotation = it.rot;
        var glow = it.glow || (S.glow ? sp.color : null);
        if (glow) sp.shadow = { color: C.rgba(glow, 0.75), blur: 1.6 * u * k, x: 0, y: 0 };
        else if (st.on === 'photo' && st.shade) sp.shadow = { color: 'rgba(0,0,0,0.55)', blur: 1.2 * u, x: 0, y: 0.2 * u };
        var t = env.text(sp);
        L.push(t);
        y = t.y + t.h + (it.bgFill ? 0.6 * u * k : 0);
      });
    });
    L = L.concat(sticker(v, env, S.stickerAt || [87, 13, 14], -8));
    page.layers = L;
    return page;
  }

  function sticker(v, env, at, rot) {
    if (!v.sticker) return [];
    var u = env.W / 100, cx = at[0] * u, cy = at[1] * env.H / 100, d = at[2] * u;
    var words = v.stickerText || 'Explicit lyrics';
    var out = [];
    out.push(env.ellipse({ id: 'sticker', name: 'Sticker', x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: '#111111', shadow: { color: 'rgba(0,0,0,.3)', blur: 1.2 * u, x: 0, y: 0.4 * u } }));
    out.push(env.ellipse({ id: 'sticker-ring', name: 'Sticker ring', x: cx - d * 0.42, y: cy - d * 0.42, w: d * 0.84, h: d * 0.84, fill: { type: 'none' }, stroke: { width: Math.max(2, d * 0.02), color: '#FFFFFF' } }));
    var t = env.text({ id: 'sticker-text', name: 'Sticker words', text: words, x: cx - d * 0.3, y: 0, w: d * 0.6, font: 'Inter', weight: 700, size: d * 0.14, min: d * 0.07, maxLines: 3, lineHeight: 1.05, uppercase: true, tracking: 0.04, align: 'center', color: '#FFFFFF', balance: true });
    t.y = cy - t.h / 2;
    out.forEach(function (l) { l.rotation = rot; });
    t.rotation = rot;
    out.push(t);
    return out;
  }

  var STYLES = [
    { id: 'photo', name: 'Photo' },
    { id: 'type', name: 'Big type' },
    { id: 'duotone', name: 'Duotone' },
    { id: 'classical', name: 'Classical' },
    { id: 'handmade', name: 'Handmade' }
  ];
  ORDER.forEach(function (id) { var s = { id: id, name: LOOKS[id].name }; if (LOOKS[id].group) s.group = LOOKS[id].group; STYLES.push(s); });

  LE.makers.register({
    id: 'albumcover',
    name: 'Album cover',
    category: 'Social',
    summary: 'An album or single cover with your photo, the artist and the title.',
    keywords: ['album', 'cover', 'single', 'ep', 'music', 'band', 'playlist', 'mixtape', 'record', 'vinyl', 'streaming', 'artwork'],
    sizes: [
      'square',
      { id: 'release', name: 'Release 3000²', w: 3000, h: 3000 }
    ],
    inputs: [
      { key: 'artist', label: 'Artist', type: 'text', required: true, max: 40, placeholder: 'The Night Owls' },
      { key: 'title', label: 'Title', type: 'text', required: true, max: 50, placeholder: 'Monsoon Tapes' },
      { key: 'photo', label: 'Photo', type: 'photo' },
      { key: 'note', label: 'Small print', type: 'text', max: 40, placeholder: 'Vol. 1 · 2026' },
      { key: 'sticker', label: 'Sticker', type: 'toggle', default: false, hint: 'A round sticker on the cover' },
      { key: 'stickerText', label: 'Sticker words', type: 'text', max: 24, placeholder: 'Explicit lyrics' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: STYLES,
    sample: { values: { artist: 'The Night Owls', title: 'Monsoon Tapes', photo: 'sample:sky-04', note: 'Vol. 1 · 2026', sticker: true, stickerText: 'Explicit lyrics' } },
    build: function (v, env) {
      if (LOOKS[env.style]) return { name: v.artist + ' — ' + v.title, pages: [compose(LOOKS[env.style], v, env)] };
      return legacy(v, env);
    }
  });

  /* The first five styles, unchanged. */
  function legacy(v, env) {
    var W = env.W, H = env.H, C = env.color, style = env.style;
    var u = W / 100, M = 6 * u;
    var L = [], page;
    function stk(cx, cy, d, rot) { return sticker(v, env, [cx / u, cy / (H / 100), d / u], rot); }

    if (style === 'photo') {
      page = env.page('#15151A');
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add your photo' }));
      if (v.photo) L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H * 0.42, fill: { type: 'linear', angle: 90, colors: ['rgba(10,10,14,0.78)', 'rgba(10,10,14,0.35)', 'rgba(10,10,14,0)'] } }));
      var a = env.text({ id: 'artist', name: 'Artist', text: v.artist, x: M, y: M, w: W * 0.7, font: 'Inter', weight: 700, size: 4.4 * u, min: 2.4 * u, maxLines: 2, uppercase: true, tracking: 0.14, color: v.photo ? '#FFFFFF' : '#16131C' });
      var t = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: a.y + a.h + 1 * u, w: W * 0.7, font: 'Instrument Serif', weight: 400, italic: true, size: 7 * u, min: 3.4 * u, maxLines: 2, lineHeight: 1.05, color: v.photo ? '#FFFFFF' : '#16131C' });
      L.push(a, t);
      if (v.note) {
        if (v.photo) L.push(env.rect({ id: 'scrim-bottom', name: 'Shade', x: 0, y: H * 0.8, w: W, h: H * 0.2, fill: { type: 'linear', angle: 90, colors: ['rgba(10,10,14,0)', 'rgba(10,10,14,0.6)'] } }));
        var nt0 = env.text({ id: 'note', name: 'Small print', text: v.note, x: M, y: 0, w: W * 0.6, font: 'Inter', weight: 700, size: 2.4 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.12, color: v.photo ? '#FFFFFF' : '#16131C' });
        nt0.y = H - M - nt0.h; L.push(nt0);
      }
      L = L.concat(stk(W - M - 9 * u, H - M - 9 * u, 18 * u, -10));
    } else if (style === 'type') {
      var bg = v.accent || '#F2EDE4';
      page = env.page(bg);
      var ink = C.readable(bg, ['#141414', '#FFFFFF']);
      var ph = v.photo ? 34 * u : 0;
      var title = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: M, w: W - 2 * M, h: H - 2 * M - (ph ? ph + 6 * u : 14 * u), font: 'Archivo Black', weight: 400, size: 22 * u, min: 6 * u, maxLines: 5, lineHeight: 0.9, tracking: -0.04, uppercase: true, color: ink });
      L.push(title);
      var by = H - M;
      if (v.photo) L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W - M - ph, y: H - M - ph, w: ph, h: ph, label: 'Add your photo' }));
      var aw = W - 2 * M - (ph ? ph + 4 * u : 0);
      var art = env.text({ id: 'artist', name: 'Artist', text: v.artist, x: M, y: 0, w: aw, font: 'Inter', weight: 700, size: 4.4 * u, min: 2.2 * u, maxLines: 3, color: ink });
      var nt = v.note ? env.text({ id: 'note', name: 'Small print', text: v.note, x: M, y: 0, w: aw, font: 'Inter', weight: 400, size: 2.6 * u, min: 1.6 * u, maxLines: 2, color: ink }) : null;
      if (nt) { nt.y = by - nt.h; by = nt.y - 1 * u; }
      art.y = by - art.h;
      L.push(env.rect({ id: 'rule', name: 'Rule', x: M, y: art.y - 2.4 * u, w: aw, h: Math.max(2, 0.4 * u), fill: ink }));
      L.push(art); if (nt) L.push(nt);
      L = L.concat(v.photo ? stk(W - M - ph, H - M - ph, 15 * u, 12) : stk(W - M - 9 * u, H - M - 9 * u, 16 * u, 12));
    } else if (style === 'duotone') {
      var tone = v.accent || '#2E5BFF';
      page = env.page('#111111');
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add your photo', adjust: { saturation: -100, contrast: 30, grain: 14 } }));
      if (v.photo) L.push(env.rect({ id: 'tone', name: 'Duotone colour', x: 0, y: 0, w: W, h: H, fill: tone, blend: 'multiply' }));
      var ink3 = '#FFFFFF';
      var plate = C.shade(tone, 0.55);
      var t3 = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: 0, w: W - 2 * M, font: 'Anton', weight: 400, size: 15 * u, min: 5 * u, maxLines: 3, lineHeight: 0.95, uppercase: true, color: ink3 });
      var a3 = env.text({ id: 'artist', name: 'Artist', text: v.artist, x: M, y: 0, w: W - 2 * M, font: 'Space Grotesk', weight: 700, size: 4 * u, min: 2 * u, maxLines: 2, uppercase: true, tracking: 0.2, color: ink3 });
      var bandH = t3.h + a3.h + 9 * u;
      L.push(env.rect({ id: 'band', name: 'Band', x: 0, y: H - bandH, w: W, h: bandH, fill: C.readable(plate, ['#FFFFFF']) === '#FFFFFF' && C.contrast('#FFFFFF', plate) >= 4.5 ? plate : '#111111' }));
      a3.y = H - bandH + 3.5 * u; t3.y = a3.y + a3.h + 1 * u;
      L.push(a3, t3);
      if (v.note) L.push(env.text({ id: 'note', name: 'Small print', text: v.note, x: M, y: M, w: W - 2 * M, font: 'Space Grotesk', weight: 700, size: 2.6 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.2, align: 'right', color: '#FFFFFF', background: { color: '#111111', padding: 0.8 * u } }));
      L = L.concat(stk(W - M - 9 * u, H - bandH - 6 * u, 17 * u, -8));
    } else if (style === 'classical') {
      var cream = '#F3EDE2', ink4 = '#2A2420', gold = C.ensure(v.accent || '#8C6A3F', cream, 4.5);
      page = env.page(cream);
      L.push(env.rect({ id: 'frame', name: 'Frame', x: 3 * u, y: 3 * u, w: W - 6 * u, h: H - 6 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.3 * u), color: gold } }));
      var a4 = env.text({ id: 'artist', name: 'Artist', text: v.artist, x: 10 * u, y: 9 * u, w: W - 20 * u, font: 'Cormorant Garamond', weight: 700, size: 4.4 * u, min: 2.2 * u, maxLines: 2, uppercase: true, tracking: 0.22, align: 'center', color: ink4, balance: true });
      L.push(a4);
      var t4 = env.text({ id: 'title', name: 'Title', text: v.title, x: 10 * u, y: 0, w: W - 20 * u, font: 'Cormorant Garamond', weight: 400, italic: true, size: 9 * u, min: 4 * u, maxLines: 2, lineHeight: 1.0, align: 'center', color: ink4, balance: true });
      var n4 = v.note ? env.text({ id: 'note', name: 'Small print', text: v.note, x: 10 * u, y: 0, w: W - 20 * u, font: 'Cormorant Garamond', weight: 700, size: 2.8 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.2, align: 'center', color: gold }) : null;
      var yb = H - 9 * u;
      if (n4) { n4.y = yb - n4.h; yb = n4.y - 1.4 * u; }
      t4.y = yb - t4.h;
      var archTop = a4.y + a4.h + 4 * u, archBottom = t4.y - 4 * u;
      var ah = Math.max(16 * u, archBottom - archTop), awd = Math.min(W * 0.5, ah * 0.78);
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: (W - awd) / 2, y: archTop, w: awd, h: ah, label: 'Add your photo', maskPath: 'M0 ' + ah + 'L0 ' + (awd / 2) + 'A' + (awd / 2) + ' ' + (awd / 2) + ' 0 0 1 ' + awd + ' ' + (awd / 2) + 'L' + awd + ' ' + ah + 'Z', adjust: { saturation: -20, warmth: 6, fade: 8 } }));
      L.push(t4); if (n4) L.push(n4);
      L = L.concat(stk(W - 14 * u, archTop + 10 * u, 16 * u, 10));
    } else {
      var kraft = '#D9C4A0', ink5 = '#22180F';
      page = env.page(kraft);
      var t5 = env.text({ id: 'title', name: 'Title', text: v.title, x: M, y: 0, w: W - 2 * M, font: 'Caveat', weight: 700, size: 10 * u, min: 4 * u, maxLines: 2, lineHeight: 1.0, align: 'center', color: ink5, balance: true });
      var a5 = env.text({ id: 'artist', name: 'Artist', text: v.artist, x: M, y: 0, w: W - 2 * M, font: 'Shadows Into Light', weight: 400, size: 5 * u, min: 2.6 * u, maxLines: 1, align: 'center', color: ink5 });
      var n5 = v.note ? env.text({ id: 'note', name: 'Small print', text: v.note, x: M, y: 0, w: W - 2 * M, font: 'Space Mono', weight: 400, size: 2.2 * u, min: 1.4 * u, maxLines: 1, align: 'center', color: ink5 }) : null;
      var textH = t5.h + a5.h + (n5 ? n5.h + 1.4 * u : 0);
      var py = 9 * u, pw = Math.min(W * 0.62, H - py - 4 * u - textH - 4 * u - 2.4 * u), px = (W - pw) / 2 + 2 * u;
      L.push(env.rect({ id: 'print', name: 'Print', x: px - 2.4 * u, y: py - 2.4 * u, w: pw + 4.8 * u, h: pw + 4.8 * u, fill: '#FBF8F2', rotation: -4, shadow: { color: 'rgba(40,25,5,.3)', blur: 2 * u, x: 0, y: 0.8 * u } }));
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: px, y: py, w: pw, h: pw, rotation: -4, label: 'Add your photo', adjust: { warmth: 12, fade: 12, grain: 12 } }));
      L.push(env.rect({ id: 'tape', name: 'Tape', x: px + pw / 2 - 9 * u, y: py - 4.5 * u, w: 18 * u, h: 5 * u, fill: 'rgba(255,250,235,0.6)', rotation: 3 }));
      var yb5 = H - 4 * u;
      if (n5) { n5.y = yb5 - n5.h; yb5 = n5.y - 1.4 * u; }
      a5.y = yb5 - a5.h; t5.y = a5.y - t5.h;
      L.push(t5, a5); if (n5) L.push(n5);
      L = L.concat(stk(px + pw - 4 * u, py + pw - 6 * u, 16 * u, 14));
    }
    page.layers = L;
    return { name: v.artist + ' — ' + v.title, pages: [page] };
  }
})();
