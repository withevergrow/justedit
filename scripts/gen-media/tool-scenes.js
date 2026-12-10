#!/usr/bin/env node
/* Tool illustrations for the All tools page (/tools/): one SVG sprite, one <symbol> per tool, drawn by hand in code.
   Run from the repo root:  node scripts/gen-media/tool-scenes.js   ->  assets/img/tool-scenes.svg

   The system (keep every new scene inside it):
   - Grid: viewBox 0 0 160 100, objects inside x 14..146, y 10..90, coordinates on whole or half units.
   - Strokes: 2 units for outlines, round caps and joins; 2.5 for the one accent stroke a scene may have. No shadows,
     no gradients, no filters.
   - Fills, from the page's theme tokens through CSS variables set on the <svg> that uses the symbol (tools-page.css):
       --ti-ink    outlines and text          --ti-paper  paper, photo and card faces
       --ti-soft   the soft family tint       --ti-accent one accent per scene (a sun, a mark, a filled part)
       --ti-mute   text lines and rules
     so a scene follows light and dark and every skin. Labels are ink on paper; the only marks on the accent (a page
     number, a check, a stamp word) are paper-coloured, which is the page's own text-on-accent pairing.
   - Motifs shared by all scenes: the photo (paper card, soft hill, accent sun), the page (folded corner, mute lines),
     the tag (paper chip with an accent notch and a label), the arrow (ink, open head).
   The fallbacks after each var() are neutral greys so the file still reads when opened on its own. */
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '..', 'assets', 'img', 'tool-scenes.svg');
const r = (n) => Math.round(n * 2) / 2;

/* ---------- Motifs ---------- */
function photo(x, y, w, h, o) {
  o = o || {};
  const m = Math.min(w, h);
  const hill = `M${r(x + 3)} ${r(y + h - 3)}L${r(x + w * 0.34)} ${r(y + h * 0.44)}L${r(x + w * 0.54)} ${r(y + h * 0.7)}L${r(x + w * 0.68)} ${r(y + h * 0.56)}L${r(x + w - 3)} ${r(y + h - 3)}Z`;
  return `<rect class="p" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="3"/>` +
    `<path class="s" d="${hill}"/><path class="o" d="${hill.replace(/Z$/, '')}"/>` +
    (o.sun === false ? '' : `<circle class="a" cx="${r(x + w * 0.74)}" cy="${r(y + h * 0.3)}" r="${r(Math.max(2.5, m * 0.1))}"/>`);
}
function page(x, y, w, h, o) {
  o = o || {};
  const f = 9;
  let s = `<path class="p" d="M${r(x)} ${r(y)}H${r(x + w - f)}L${r(x + w)} ${r(y + f)}V${r(y + h)}H${r(x)}Z"/><path class="o" d="M${r(x + w - f)} ${r(y)}V${r(y + f)}H${r(x + w)}"/>`;
  if (o.lines !== false) {
    const top = o.top || y + 15;
    const end = y + h - (o.bottom || 7);
    for (let i = 0, yy = top; yy <= end; i++, yy += 7) {
      const short = (i % 3 === 2) ? 0.45 : (i % 2 ? 0.2 : 0);
      s += `<path class="m" d="M${r(x + 7)} ${r(yy)}H${r(x + w - 7 - (w - 14) * short)}"/>`;
    }
  }
  return s;
}
function tag(x, y, label, w) {
  w = w || Math.max(26, label.length * 6 + 14);
  return `<rect class="p" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="14" rx="4"/><rect class="a" x="${r(x + 3.5)}" y="${r(y + 3.5)}" width="3" height="7" rx="1.5"/>` +
    `<text class="t" x="${r(x + w / 2 + 2.5)}" y="${r(y + 10)}" text-anchor="middle">${label}</text>`;
}
function arrow(x1, y, x2) {
  const d = x2 > x1 ? 1 : -1;
  return `<path class="o" d="M${x1} ${y}H${x2}M${x2 - 5 * d} ${y - 5}L${x2} ${y}L${x2 - 5 * d} ${y + 5}"/>`;
}
function darrow(x, y1, y2) {
  return `<path class="o" d="M${x} ${y1}V${y2}M${x - 5} ${y2 - 5}L${x} ${y2}L${x + 5} ${y2 - 5}"/>`;
}
const text = (x, y, s, cls, anchor) => `<text class="${cls || 't'}" x="${x}" y="${y}"${anchor ? ` text-anchor="${anchor}"` : ''}>${s}</text>`;
const check = (cx, cy, rr) => `<circle class="ap" cx="${cx}" cy="${cy}" r="${rr || 9}"/><path class="oc" d="M${cx - 4} ${cy}l3 3 5.5-6"/>`;
const sparkle = (cx, cy, s) => { s = s || 5; return `<path class="ap" d="M${cx} ${cy - s}Q${cx + s * 0.2} ${cy - s * 0.2} ${cx + s} ${cy}Q${cx + s * 0.2} ${cy + s * 0.2} ${cx} ${cy + s}Q${cx - s * 0.2} ${cy + s * 0.2} ${cx - s} ${cy}Q${cx - s * 0.2} ${cy - s * 0.2} ${cx} ${cy - s}Z"/>`; };
const handles = (x, y, w, h) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => `<rect class="ap" x="${r(a - 3)}" y="${r(b - 3)}" width="6" height="6" rx="1.5"/>`).join('');

/* A file card: a page holding a small photo, a format tag over its foot. */
function fileCard(x, label, o) {
  o = o || {};
  return page(x, 16, 44, 60, { lines: false }) + photo(x + 6, 28, 32, 22, { sun: !o.noSun }) +
    `<path class="m" d="M${x + 7} 58H${x + 34}"/>` + tag(x - 4, 66, label, 40);
}
function convert(a, b) { return fileCard(20, a, { noSun: true }) + arrow(74, 46, 88) + fileCard(98, b); }
const KB_FILL = { 10: 0.18, 20: 0.3, 50: 0.48, 100: 0.68, 200: 0.88 };
function kb(n) {
  const w = 52, f = KB_FILL[n];
  return photo(16, 22, 58, 44) + `<path class="o dash" d="M12 18H78V70H12Z"/>` + arrow(84, 44, 94) +
    tag(98, 22, '≤ ' + n + ' KB', w) +
    `<rect class="p" x="98" y="44" width="${w}" height="10" rx="5"/><rect class="a" x="100" y="46" width="${r((w - 4) * f)}" height="6" rx="3"/>` +
    `<path class="m" d="M98 66H140M98 74H128"/>`;
}

/* ---------- Scenes, by tool (site.json id, or the TOOLS slug for tools built by scripts/build.js) ---------- */
const S = {
  /* Images: resize and shrink */
  'image-compressor': () => `<path class="o dash" d="M26 16H134V84H26Z"/>` + photo(48, 30, 64, 40) +
    `<path class="ao" d="M30 50H42M37 45l5 5-5 5M130 50H118M123 45l-5 5 5 5"/>`,
  'image-resizer': () => photo(30, 34, 58, 42) + `<path class="o dash" d="M30 18H130V76"/>` + handles(30, 34, 58, 42) +
    `<path class="ao" d="M96 30l18-12M106 18h8v8"/>`,
  'image-cropper': () => photo(26, 18, 108, 64) + `<rect class="veil" x="26" y="18" width="108" height="64" rx="3"/>` +
    `<path class="p" d="M50 30H112V70H50Z"/>` + photo(50, 30, 62, 40) +
    `<path class="ao" d="M44 40V24H60M118 40V24H102M44 60V76H60M118 60V76H102"/>`,
  'rotate-flip-image': () => `<g transform="rotate(-10 72 52)">${photo(40, 26, 64, 46)}</g>` +
    `<path class="ao" d="M118 30a30 30 0 0 1 4 34"/><path class="ao" d="M116 60l6 5 4-7"/>` +
    `<path class="o dash" d="M80 14V88"/>`,
  upscale: () => photo(20, 52, 30, 22) + arrow(56, 62, 70) + photo(76, 18, 66, 56) + sparkle(138, 20, 6) + sparkle(128, 84, 4),
  'photo-enhancer': () => photo(32, 18, 96, 64) + `<path class="o" d="M80 14V86"/><rect class="veil" x="32" y="18" width="48" height="64" rx="3"/><circle class="p" cx="80" cy="50" r="8"/><path class="o" d="M77.5 47l-3 3 3 3M82.5 47l3 3-3 3"/>` + sparkle(140, 24, 6) + sparkle(138, 78, 4),
  'object-remover': () => photo(28, 18, 84, 64, { sun: false }) + `<circle class="o dash" cx="88" cy="42" r="15"/><path class="o" d="M88 48v-9M84 34a4 4 0 1 1 8 0 4 4 0 0 1-8 0z" opacity=".45"/><g transform="rotate(-40 120 62)"><rect class="p" x="104" y="52" width="36" height="20" rx="4"/><path class="a" d="M108 53h7v18h-7a3 3 0 0 1-3-3V56a3 3 0 0 1 3-3z"/><path class="o" d="M116 52v20"/></g>`,

  /* Images: exact sizes for forms */
  'compress-image-to-10kb': () => kb(10),
  'compress-image-to-20kb': () => kb(20),
  'compress-image-to-50kb': () => kb(50),
  'compress-image-to-100kb': () => kb(100),
  'compress-image-to-200kb': () => kb(200),
  'resize-signature': () => `<rect class="p" x="24" y="24" width="112" height="52" rx="3"/>` +
    `<path class="ao" d="M36 56c8-2 10-20 17-20 6 0-2 24 5 24 5 0 7-14 12-14 4 0 2 10 6 10 5 0 9-7 15-8 8-1 15 1 24 3"/>` +
    `<path class="m" d="M36 66H124"/>` + handles(24, 24, 112, 52),
  'passport-size-photo-maker': () => `<rect class="p" x="52" y="14" width="56" height="70" rx="3"/>` +
    `<path class="s" d="M58 84c1-14 10-20 22-20s21 6 22 20z"/><path class="o" d="M58 84c1-14 10-20 22-20s21 6 22 20"/>` +
    `<circle class="sp" cx="80" cy="44" r="12"/><path class="ao" d="M40 14V84M36 14h8M36 84h8M52 92H108M52 88v8M108 88v8"/>` +
    text(124, 52, '35×45', 't') ,

  /* Images: change the format */
  'image-converter': () => convert('JPG', 'WEBP'),
  'png-to-jpg': () => convert('PNG', 'JPG'),
  'jpg-to-png': () => convert('JPG', 'PNG'),
  'webp-to-png': () => convert('WEBP', 'PNG'),
  'webp-to-jpg': () => convert('WEBP', 'JPG'),
  'png-to-webp': () => convert('PNG', 'WEBP'),
  'jpg-to-webp': () => convert('JPG', 'WEBP'),
  'heic-to-jpg': () => convert('HEIC', 'JPG'),
  'avif-to-jpg': () => convert('AVIF', 'JPG'),
  'image-to-base64': () => photo(18, 26, 50, 40) + arrow(74, 46, 88) +
    `<rect class="p" x="92" y="18" width="52" height="58" rx="3"/>` + text(98, 32, 'data:', 't') +
    `<path class="m" d="M98 42H138M98 50H138M98 58H132M98 66H118"/><path class="ao" d="M98 42H114"/>`,
  'favicon-generator': () => `<path class="p" d="M14 34h62a5 5 0 0 1 5 5v7H14z"/><path class="p" d="M14 46H146V84H14Z"/>` +
    `<path class="o" d="M81 46h10M14 34v12"/><rect class="ap" x="22" y="37" width="7" height="7" rx="1.5"/><path class="m" d="M34 40H70M26 60H118M26 68H96"/>` +
    `<rect class="p" x="104" y="14" width="30" height="30" rx="7"/><path class="ap" d="M119 20l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>`,

  /* Images: edit and decorate */
  'image-filters': () => photo(16, 20, 72, 60) +
    `<path class="m" d="M100 32H146M100 50H146M100 68H146"/><path class="ao" d="M100 32H128M100 50H114M100 68H136"/>` +
    `<circle class="p" cx="128" cy="32" r="4.5"/><circle class="p" cx="114" cy="50" r="4.5"/><circle class="p" cx="136" cy="68" r="4.5"/>`,
  'watermark-image': () => photo(22, 16, 116, 68) +
    `<circle class="p" cx="80" cy="50" r="16"/><path class="ao" d="M86 44a8 8 0 1 0 0 12"/>` +
    `<path class="m" d="M34 28l12-6M112 78l12-6"/>`,
  meme: () => photo(28, 14, 104, 72, { sun: false }) +
    `<rect class="p" x="40" y="20" width="80" height="12" rx="3"/><path class="o" d="M48 26H112"/>` +
    `<rect class="p" x="44" y="68" width="72" height="12" rx="3"/><path class="o" d="M52 74H108"/>`,
  frames: () => `<rect class="sp" x="34" y="12" width="92" height="76" rx="5"/><rect class="p" x="44" y="22" width="72" height="56" rx="2"/>` +
    photo(50, 28, 60, 44) + `<path class="ao" d="M28 20V12h8M132 20V12h-8"/>`,
  compare: () => `<rect class="p" x="22" y="16" width="116" height="68" rx="3"/>` +
    `<path class="s" d="M25 81L60 44l20 24 14-14 41 27z"/><path class="o" d="M25 81L60 44l20 24 14-14 41 27"/>` +
    `<path class="veil" d="M22 19a3 3 0 0 1 3-3h55v68H25a3 3 0 0 1-3-3z"/><circle class="a" cx="112" cy="34" r="7"/>` +
    `<path class="o" d="M80 12V88"/><circle class="p" cx="80" cy="50" r="8"/><path class="o" d="M77 47l-3 3 3 3M83 47l3 3-3 3"/>`,
  'color-picker': () => photo(16, 18, 76, 54) +
    `<path class="p" d="M64 58l22-22 6 6-22 22-8 2z"/><path class="ap" d="M86 36l6-6a4.2 4.2 0 0 1 6 6l-6 6z"/>` +
    `<rect class="ap" x="104" y="22" width="16" height="16" rx="4"/><rect class="sp" x="124" y="22" width="16" height="16" rx="4"/><rect class="p" x="104" y="42" width="16" height="16" rx="4"/>` +
    `<path class="m" d="M104 70H140M104 78H128"/>`,

  /* Images: privacy */
  'photo-privacy': () => photo(18, 18, 84, 62) +
    `<path class="p" d="M60 26c-7 0-12 5-12 11.5C48 46 60 56 60 56s12-10 12-18.5C72 31 67 26 60 26z"/><circle class="o" cx="60" cy="37.5" r="4"/>` +
    `<path class="ap" d="M122 30l18 7v12c0 11-8 18-18 22-10-4-18-11-18-22V37z"/><path class="oc" d="M115 50l5 5 9-10"/>`,
  metadata: () => photo(14, 26, 66, 50) +
    `<rect class="p" x="88" y="16" width="58" height="68" rx="4"/>` +
    `<circle class="a" cx="97" cy="30" r="3"/><path class="m" d="M104 30H138"/>` +
    `<circle class="a" cx="97" cy="44" r="3"/><path class="m" d="M104 44H132"/>` +
    `<circle class="a" cx="97" cy="58" r="3"/><path class="m" d="M104 58H138"/>` +
    `<path class="ao" d="M96 72H138"/>`,
  'redact-photo': () => `<rect class="p" x="26" y="16" width="108" height="68" rx="3"/>` +
    `<path class="s" d="M44 84c2-18 16-26 36-26s34 8 36 26z"/><path class="o" d="M44 84c2-18 16-26 36-26s34 8 36 26"/><circle class="sp" cx="80" cy="40" r="16"/>` +
    [[66, 28], [76, 28], [86, 28], [66, 38], [76, 38], [86, 38], [66, 48], [76, 48], [86, 48]].map(([x, y], i) => `<rect class="${i % 2 ? 'ap' : 'i'}" x="${x - 1}" y="${y - 2}" width="10" height="10" rx="1"/>`).join(''),

  /* PDFs */
  'merge-pdf': () => page(14, 14, 36, 48) + page(32, 34, 36, 48) + arrow(76, 50, 90) +
    `<path class="sp" d="M104 20h40v66h-40z"/>` + page(98, 14, 42, 66) + tag(104, 66, 'PDF', 32),
  'split-pdf': () => page(16, 18, 46, 64) + arrow(68, 50, 82) + page(92, 12, 38, 34) + page(104, 54, 38, 34) +
    `<path class="ao dash" d="M88 50H146"/>`,
  'organize-pdf': () => page(16, 34, 34, 46) + `<g transform="rotate(-6 80 40)">${page(62, 16, 36, 48)}</g>` + page(110, 34, 34, 46) +
    `<path class="ao" d="M64 82q16 10 32 0M90 77l6 5-7 3"/>` + text(33, 88, '1', 't', 'middle') + text(127, 88, '3', 't', 'middle'),
  'rotate-pdf': () => `<g transform="rotate(14 68 50)">${page(44, 16, 48, 66)}</g>` +
    `<path class="ao" d="M112 24a34 34 0 0 1 10 40"/><path class="ao" d="M114 58l8 7 5-9"/>`,
  'jpg-to-pdf': () => photo(18, 26, 50, 40) + arrow(74, 46, 88) + page(96, 16, 46, 64) + tag(100, 62, 'PDF', 34),
  'pdf-to-jpg': () => page(18, 16, 46, 64) + tag(22, 62, 'PDF', 34) + arrow(70, 46, 84) + photo(92, 26, 52, 40) + tag(98, 70, 'JPG', 34),
  'add-page-numbers': () => page(26, 14, 46, 68, { bottom: 16 }) + page(88, 14, 46, 68, { bottom: 16 }) +
    `<circle class="ap" cx="49" cy="74" r="6"/><circle class="ap" cx="111" cy="74" r="6"/>` +
    text(49, 77.5, '1', 'tc', 'middle') + text(111, 77.5, '2', 'tc', 'middle'),
  'watermark-pdf': () => page(44, 12, 72, 78) +
    `<g transform="rotate(-28 80 52)"><rect class="ap" x="44" y="45" width="72" height="14" rx="3"/>${text(80, 55, 'DRAFT', 'tc', 'middle')}</g>`,
  verify: () => page(30, 14, 54, 72) +
    `<path class="ao" d="M100 66c-3-6-4-12-4-18a16 16 0 0 1 32 0M104 70c-1-4-2-9-2-14a10 10 0 0 1 20 0c0 6 0 10-2 14M112 72c-1-5-1-10-1-16"/>` +
    check(128, 74, 9),

  /* Text */
  'word-counter': () => `<rect class="p" x="18" y="16" width="86" height="68" rx="3"/>` +
    `<path class="m" d="M28 30H94M28 40H94M28 50H86M28 60H94M28 70H70"/>` +
    `<rect class="p" x="98" y="34" width="46" height="32" rx="6"/><rect class="a" x="98" y="34" width="46" height="5" rx="2.5"/>` + text(121, 59, '248', 'tl', 'middle'),
  'case-converter': () => text(46, 62, 'Aa', 'tx', 'middle') + arrow(70, 50, 88) + text(118, 62, 'AA', 'tx', 'middle') +
    `<path class="ao" d="M98 74H138"/><path class="m" d="M26 74H66"/>`,
  'text-diff': () => `<rect class="p" x="16" y="16" width="60" height="68" rx="3"/><rect class="p" x="84" y="16" width="60" height="68" rx="3"/>` +
    `<rect class="s" x="20" y="38" width="52" height="9" rx="2"/><rect class="a" x="88" y="38" width="52" height="9" rx="2"/>` +
    `<path class="m" d="M24 28H68M24 56H68M24 66H56M92 28H136M92 56H136M92 66H124"/>` +
    `<path class="o" d="M24 42.5H34M92 42.5H102M97 38v9"/>`,
  'lorem-ipsum-generator': () => `<rect class="p" x="22" y="14" width="116" height="72" rx="3"/>` +
    `<path class="ap" d="M36 28h10v24h-3V31h-3v21h-3V40a6 6 0 0 1-1-12z"/>` +
    `<path class="m" d="M56 30H126M56 40H126M56 50H110M34 62H126M34 72H96"/>`,

  /* Utilities */
  'qr-code-generator': () => {
    const fp = (x, y) => `<rect class="p" x="${x}" y="${y}" width="20" height="20" rx="3"/><rect class="i" x="${x + 6}" y="${y + 6}" width="8" height="8" rx="1"/>`;
    const dots = [[78, 24], [86, 24], [78, 32], [62, 46], [70, 46], [86, 46], [94, 46], [62, 54], [78, 54], [94, 54], [70, 62], [86, 62], [78, 70], [94, 70], [86, 78], [70, 78]];
    return `<rect class="p" x="50" y="12" width="60" height="76" rx="5"/>` + fp(56, 18) + fp(84, 18).replace(/x="84"/, 'x="84"') + fp(56, 62) +
      dots.map(([x, y]) => `<rect class="i" x="${x - 1}" y="${y - 1}" width="6" height="6" rx="1"/>`).join('') +
      `<rect class="ap" x="78" y="54" width="10" height="10" rx="2"/><path class="ao" d="M38 28V18h8M122 28V18h-8M38 72v10h8M122 72v10h-8"/>`;
  },
  'password-generator': () => `<rect class="p" x="16" y="30" width="104" height="24" rx="6"/>` +
    [30, 42, 54, 66, 78, 90].map((x) => `<circle class="i" cx="${x}" cy="42" r="3.5"/>`).join('') +
    `<path class="o" d="M104 36v12"/><path class="m" d="M16 70H120"/><path class="ao" d="M16 70H96"/>` +
    `<path class="o" d="M130 38v-5a6 6 0 0 1 12 0v5"/><rect class="ap" x="126" y="37" width="20" height="16" rx="4"/>`,
  'uuid-generator': () => [24, 46, 68].map((y, i) => `<rect class="p" x="18" y="${y - 10}" width="124" height="16" rx="4"/>` +
    text(26, y + 1.5, ['3f2a9c1e', '7b04d61a', 'c9e1f0b2'][i], 'tm') + `<path class="${i === 1 ? 'ao' : 'm'}" d="M84 ${y - 2}H${i === 1 ? 134 : 124}"/>`).join(''),
  'json-formatter': () => `<rect class="p" x="22" y="12" width="116" height="76" rx="4"/>` + text(30, 30, '{', 'tl') + text(30, 80, '}', 'tl') +
    `<path class="ao" d="M44 36H66"/><path class="m" d="M72 36H118M56 48H78M84 48H126M56 60H74M80 60H112M44 70H62M68 70H104"/>`,
  'base64-encoder': () => `<rect class="p" x="16" y="30" width="46" height="40" rx="5"/>` + text(39, 55, 'Abc', 'tl', 'middle') +
    arrow(68, 42, 88) + arrow(92, 58, 72) + `<rect class="sp" x="98" y="30" width="46" height="40" rx="5"/>` + text(121, 55, 'QWJj', 'tl', 'middle'),
  'hash-generator': () => page(18, 16, 46, 64) + arrow(72, 48, 86) +
    `<rect class="p" x="92" y="30" width="52" height="36" rx="5"/>` + text(100, 46, '#', 'tl') +
    `<path class="ao" d="M112 42H136"/><path class="m" d="M100 56H136"/>`,
  'unit-converter': () => `<rect class="p" x="18" y="20" width="124" height="28" rx="3"/>` +
    [26, 34, 42, 50, 58, 66, 74, 82, 90, 98, 106, 114, 122, 130].map((x, i) => `<path class="${i % 4 === 0 ? 'o' : 'm'}" d="M${x} 20V${i % 4 === 0 ? 34 : 28}"/>`).join('') +
    tag(26, 62, 'cm', 32) + `<path class="ao" d="M66 69H94M88 64l6 5-6 5"/>` + tag(100, 62, 'in', 32),
  /* A Bauhaus tile card (quarter circle, arch, disc on a soft cell) beside a five-petal rose curve, with a slider under it. */
  'svg-shape-generator': () => {
    let rose = '';
    for (let i = 0; i <= 120; i++) {
      const t = Math.PI * i / 120, k = Math.cos(5 * t) * 24;
      rose += (i ? 'L' : 'M') + r(118 + k * Math.cos(t)) + ' ' + r(38 + k * Math.sin(t));
    }
    return `<rect class="p" x="16" y="12" width="68" height="68" rx="4"/>` +
      `<path class="ap" d="M20 16H50A30 30 0 0 1 20 46Z"/><rect class="sp" x="50" y="16" width="30" height="30"/><circle class="i" cx="65" cy="31" r="9"/>` +
      `<path class="sp" d="M20 76V61A15 15 0 0 1 50 61V76Z"/><path class="ap" d="M80 46V76A30 30 0 0 1 50 46Z"/>` +
      `<path class="o" d="${rose}Z"/><circle class="ap" cx="118" cy="38" r="3"/>` +
      tag(96, 66, 'SVG', 34) + `<path class="m" d="M96 86H144"/><path class="ao" d="M96 86H124"/><circle class="ap" cx="124" cy="86" r="4"/>`;
  },
  'color-converter': () => [[22, 'HEX'], [62, 'RGB'], [102, 'HSL']].map(([x, l], i) =>
    `<rect class="${['ap', 'sp', 'p'][i]}" x="${x}" y="18" width="36" height="36" rx="8"/>` + tag(x, 62, l, 36)).join(''),
  'device-check': () => `<rect class="p" x="20" y="20" width="76" height="50" rx="4"/><path class="p" d="M12 74h92l-4 8H16z"/>` +
    `<path class="m" d="M30 34H70M30 44H86M30 54H60"/>` +
    `<rect class="p" x="108" y="26" width="32" height="56" rx="6"/><path class="o" d="M120 76h8"/>` + check(124, 48, 9),
  /* One design shown on a laptop and a phone: the same photo inside each frame. */
  'mockup-generator': () => `<rect class="i" x="18" y="16" width="88" height="56" rx="4"/>` + photo(23, 21, 78, 46) +
    `<path class="p" d="M10 76h104l-5 8H15z"/>` +
    `<rect class="i" x="114" y="28" width="34" height="60" rx="6"/>` + photo(118, 34, 26, 44, { sun: false }) +
    `<circle class="a" cx="136" cy="44" r="3"/><path class="oc" d="M127 83h8"/>`,

  /* Stand-in for a tool added before its own scene exists (build-pages.js warns; tests/tools-page.test.js fails). */
  default: () => page(30, 14, 46, 66) + photo(70, 34, 62, 44),
};

/* ---------- Write ---------- */
const STYLE = `.o,.ao,.m,.oc{fill:none;stroke-linecap:round;stroke-linejoin:round}` +
  `.o{stroke:var(--ti-ink,#3a3a3c);stroke-width:2}` +
  `.oc{stroke:var(--ti-paper,#fff);stroke-width:2.5}` +
  `.ao{stroke:var(--ti-accent,#6e6e73);stroke-width:2.5}` +
  `.m{stroke:var(--ti-mute,#c7c7cc);stroke-width:2}` +
  `.p,.sp,.ap{stroke:var(--ti-ink,#3a3a3c);stroke-width:2;stroke-linejoin:round}` +
  `.p{fill:var(--ti-paper,#fff)}.s,.sp{fill:var(--ti-soft,#e5e5ea)}.a,.ap{fill:var(--ti-accent,#6e6e73)}.i{fill:var(--ti-ink,#3a3a3c)}` +
  `.veil{fill:var(--ti-ink,#3a3a3c);opacity:.14}.dash{stroke-dasharray:3 4}` +
  `text{fill:var(--ti-ink,#3a3a3c);font-weight:700;letter-spacing:.02em}.t{font-size:8.5px}.tc{font-size:8px;fill:var(--ti-paper,#fff)}` +
  `.tl{font-size:15px}.tm{font-size:9px;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:600}.tx{font-size:30px;letter-spacing:-.02em}`;

function build() {
  const ids = Object.keys(S);
  const symbols = ids.map((id) => `<symbol id="s-${id}" viewBox="0 0 160 100">${S[id]()}</symbol>`).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Generated by scripts/gen-media/tool-scenes.js. Do not edit by hand. -->\n<style>${STYLE}</style>\n${symbols}\n</svg>\n`;
  fs.writeFileSync(OUT, svg);
  return { ids, bytes: Buffer.byteLength(svg) };
}

module.exports = { SCENES: S, build };
if (require.main === module) {
  const { ids, bytes } = build();
  console.log('wrote ' + path.relative(process.cwd(), OUT) + ': ' + ids.length + ' scenes, ' + (bytes / 1024).toFixed(1) + ' KB');
}
