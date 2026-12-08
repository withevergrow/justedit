/* JustEdit: the Campaign kit. Original vector art (CC0, made for JustEdit; docs/licenses/campaign-kit.md) and
   editable components for ad and social posters, as plain open-format layers (docs/FORMAT-DESIGN.md).
   One file for both sides: the studio's Elements › Campaign kit (le-studio-campaign.js) and the template builder
   (scripts/design-templates/campaign-*.js, in Node). No DOM needed.

   LE.campaignParts.svg(id, opts)             → SVG markup of one sticker (colours from opts)
   LE.campaignParts.stickers                   → [{ id, name, group, tags, w, h, colors }]
   LE.campaignParts.part(kind, opts)           → [layer, ...] at opts.x, opts.y, opts.w (page units)
   LE.campaignParts.parts                      → [{ id, name, group, tags, opts }] the components Elements offers
   Text in components is real text; photos are empty slots (opts.photo fills one with a template's stock reference). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { var LE = root.LE = root.LE || {}; LE.campaignParts = api; }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var r1 = function (n) { return Math.round(n * 10) / 10; };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  function svgWrap(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>'; }
  function esc(s) { return String(s).replace(/[^#\w(),.%\s-]/g, ''); }

  /* ---------- Shapes as paths ---------- */
  function wavyPath(cx, cy, R, amp, n) {
    var d = '';
    for (var i = 0; i <= 360; i++) {
      var a = i / 360 * Math.PI * 2, r = R + amp * Math.sin(a * n);
      d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * r) + ' ' + r1(cy + Math.sin(a) * r);
    }
    return d + 'Z';
  }
  function burstPath(cx, cy, R, inner, n, rot) {
    var d = '';
    for (var i = 0; i < n * 2; i++) {
      var a = (i / (n * 2)) * Math.PI * 2 + (rot || 0) - Math.PI / 2, r = i % 2 ? R * inner : R;
      d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * r) + ' ' + r1(cy + Math.sin(a) * r);
    }
    return d + 'Z';
  }
  function starPath(cx, cy, R) { return burstPath(cx, cy, R, 0.45, 5, 0); }
  function heartPath(cx, cy, s) {
    var p = function (x, y) { return r1(cx + x * s) + ' ' + r1(cy + y * s); };
    return 'M' + p(0, -0.35) + 'C' + p(-0.35, -0.95) + ' ' + p(-1.15, -0.45) + ' ' + p(-0.85, 0.15) + 'C' + p(-0.6, 0.55) + ' ' + p(-0.2, 0.75) + ' ' + p(0, 0.95)
      + 'C' + p(0.2, 0.75) + ' ' + p(0.6, 0.55) + ' ' + p(0.85, 0.15) + 'C' + p(1.15, -0.45) + ' ' + p(0.35, -0.95) + ' ' + p(0, -0.35) + 'Z';
  }
  function sparklePath(cx, cy, s) {
    var p = function (x, y) { return r1(cx + x * s) + ' ' + r1(cy + y * s); };
    return 'M' + p(0, -1) + 'Q' + p(0.12, -0.12) + ' ' + p(1, 0) + 'Q' + p(0.12, 0.12) + ' ' + p(0, 1) + 'Q' + p(-0.12, 0.12) + ' ' + p(-1, 0) + 'Q' + p(-0.12, -0.12) + ' ' + p(0, -1) + 'Z';
  }
  function zigzag(w, h, tooth) {
    var d = 'M0 ' + tooth, n = Math.round(w / (tooth * 2)), step = w / n, i;
    for (i = 0; i < n; i++) d += 'L' + r1(i * step + step / 2) + ' 0L' + r1((i + 1) * step) + ' ' + tooth;
    d += 'L' + w + ' ' + (h - tooth);
    for (i = n; i > 0; i--) d += 'L' + r1(i * step - step / 2) + ' ' + h + 'L' + r1((i - 1) * step) + ' ' + (h - tooth);
    return d + 'Z';
  }

  /* ---------- Stickers (SVG) ---------- */
  var ART = {
    'wavy-badge': { name: 'Wavy badge', group: 'badges', tags: 'wavy circle badge seal scallop', w: 200, h: 200, colors: ['#C6F432'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + wavyPath(100, 100, 92, 5.5, 16) + '"/>'; } },
    'wavy-ring': { name: 'Wavy ring badge', group: 'badges', tags: 'wavy circle badge ring outline', w: 200, h: 200, colors: ['#FF5A1F', '#FFF4E0'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + wavyPath(100, 100, 92, 5.5, 16) + '"/><circle cx="100" cy="100" r="62" fill="none" stroke="' + c[1] + '" stroke-width="2.5"/>'; } },
    'starburst': { name: 'Starburst', group: 'badges', tags: 'starburst burst sale sticker price', w: 200, h: 200, colors: ['#FFD23F'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + burstPath(100, 100, 96, 0.8, 22, 0) + '"/>'; } },
    'starburst-bold': { name: 'Bold burst', group: 'badges', tags: 'burst explosion pow sale sticker', w: 200, h: 200, colors: ['#FF3B6B'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + burstPath(100, 100, 98, 0.62, 12, 0.12) + '"/>'; } },
    'scallop-stamp': { name: 'Stamp', group: 'badges', tags: 'stamp seal scallop postage badge', w: 200, h: 200, colors: ['#1F3BFF', '#FFFFFF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + wavyPath(100, 100, 90, 7, 24) + '"/><circle cx="100" cy="100" r="70" fill="none" stroke="' + c[1] + '" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>'; } },
    'pill-sticker': { name: 'Pill sticker', group: 'badges', tags: 'pill label tag sticker capsule', w: 320, h: 120, colors: ['#FF3B3B'],
      draw: function (c) { return '<rect x="4" y="4" width="312" height="112" rx="56" fill="' + c[0] + '"/><rect x="16" y="16" width="288" height="88" rx="44" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".7"/>'; } },
    'verified': { name: 'Verified tick', group: 'social', tags: 'verified check tick blue badge', w: 100, h: 100, colors: ['#2F80FF', '#FFFFFF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + wavyPath(50, 50, 44, 4, 10) + '"/><path d="M31 51l13 12 25-27" fill="none" stroke="' + c[1] + '" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'; } },
    'stars-5': { name: 'Five stars', group: 'social', tags: 'stars rating review five 5 star', w: 300, h: 60, colors: ['#FFB800'],
      draw: function (c) { var s = ''; for (var i = 0; i < 5; i++) s += '<path fill="' + c[0] + '" d="' + starPath(30 + i * 60, 32, 28) + '"/>'; return s; } },
    'heart-stream': { name: 'Heart stream', group: 'social', tags: 'hearts love like stream live reaction', w: 160, h: 320, colors: ['#FF2E63', '#FF7AA2', '#FFB3C8'],
      draw: function (c) {
        var hs = [[96, 280, 26, 0], [62, 222, 22, 1], [104, 168, 19, 0], [70, 118, 16, 2], [98, 74, 13, 1], [76, 36, 10, 2]];
        return hs.map(function (h) { return '<path fill="' + c[h[3]] + '" d="' + heartPath(h[0], h[1], h[2]) + '"/>'; }).join('');
      } },
    'heart': { name: 'Heart', group: 'doodles', tags: 'heart love like', w: 120, h: 110, colors: ['#FF2E63'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + heartPath(60, 52, 52) + '"/>'; } },
    'sparkle': { name: 'Sparkle', group: 'doodles', tags: 'sparkle star twinkle shine glint', w: 120, h: 120, colors: ['#FFFFFF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + sparklePath(60, 60, 58) + '"/>'; } },
    'sparkles-3': { name: 'Sparkles', group: 'doodles', tags: 'sparkles stars twinkle shine magic', w: 200, h: 200, colors: ['#FFE14D'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="' + sparklePath(78, 92, 66) + '"/><path fill="' + c[0] + '" d="' + sparklePath(158, 44, 30) + '"/><path fill="' + c[0] + '" d="' + sparklePath(160, 152, 20) + '"/>'; } },
    'swoosh': { name: 'Scribble swoosh', group: 'doodles', tags: 'swoosh scribble loop line brush stroke', w: 320, h: 140, colors: ['#111111'],
      draw: function (c) { return '<path d="M12 112C70 30 150 18 176 58C198 92 150 122 128 96C104 66 170 26 236 34C268 38 292 50 308 66" fill="none" stroke="' + c[0] + '" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'; } },
    'underline': { name: 'Scribble underline', group: 'doodles', tags: 'underline scribble marker highlight', w: 320, h: 60, colors: ['#FF5A1F'],
      draw: function (c) { return '<path d="M10 26C80 12 200 8 310 18M24 44C120 32 220 30 296 38" fill="none" stroke="' + c[0] + '" stroke-width="9" stroke-linecap="round"/>'; } },
    'circle-scribble': { name: 'Circled', group: 'doodles', tags: 'circle scribble highlight marker ring', w: 320, h: 160, colors: ['#FF2E63'],
      draw: function (c) { return '<path d="M196 20C116 6 22 28 14 76C6 128 120 150 200 142C276 134 314 104 306 70C298 34 222 14 150 18" fill="none" stroke="' + c[0] + '" stroke-width="7" stroke-linecap="round"/>'; } },
    'arrow-scribble': { name: 'Hand-drawn arrow', group: 'doodles', tags: 'arrow pointer scribble hand drawn', w: 240, h: 160, colors: ['#111111'],
      draw: function (c) { return '<path d="M14 132C46 60 120 30 210 40" fill="none" stroke="' + c[0] + '" stroke-width="9" stroke-linecap="round"/><path d="M176 14L216 40L182 74" fill="none" stroke="' + c[0] + '" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'; } },
    'lightning': { name: 'Lightning bolt', group: 'doodles', tags: 'lightning bolt energy power flash', w: 120, h: 200, colors: ['#FFE14D', '#111111'],
      draw: function (c) { return '<path d="M72 6L14 112H58L42 194L106 78H62Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="6" stroke-linejoin="round"/>'; } },
    'smiley': { name: 'Smiley', group: 'doodles', tags: 'smiley smile face happy emoji', w: 160, h: 160, colors: ['#FFD23F', '#111111'],
      draw: function (c) { return '<circle cx="80" cy="80" r="74" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="6"/><ellipse cx="56" cy="64" rx="8" ry="13" fill="' + c[1] + '"/><ellipse cx="104" cy="64" rx="8" ry="13" fill="' + c[1] + '"/><path d="M44 96C58 124 102 124 116 96" fill="none" stroke="' + c[1] + '" stroke-width="7" stroke-linecap="round"/>'; } },
    'peace-hand': { name: 'Peace hand', group: 'doodles', tags: 'peace hand victory v sign fingers', w: 200, h: 240, colors: ['#FFD23F', '#111111'],
      draw: function (c) {
        var st = ' fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="7" stroke-linejoin="round"';
        return '<rect x="56" y="18" width="36" height="120" rx="18" transform="rotate(-12 74 130)"' + st + '/>' +
          '<rect x="104" y="12" width="36" height="126" rx="18" transform="rotate(12 122 130)"' + st + '/>' +
          '<path d="M46 124Q46 104 66 104H150Q170 104 170 126V168Q170 224 112 228H100Q46 224 46 168Z"' + st + '/>' +
          '<rect x="96" y="110" width="76" height="32" rx="16"' + st + '/><rect x="96" y="142" width="70" height="30" rx="15"' + st + '/>' +
          '<rect x="26" y="136" width="86" height="34" rx="17" transform="rotate(-24 70 153)"' + st + '/>';
      } },
    'thumbs-up': { name: 'Thumbs up', group: 'doodles', tags: 'thumbs up like ok good hand', w: 200, h: 200, colors: ['#7CDBFF', '#111111'],
      draw: function (c) {
        var st = ' fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="7" stroke-linejoin="round"';
        return '<rect x="18" y="86" width="44" height="98" rx="10"' + st + '/><path d="M62 92L96 30Q104 14 118 22Q130 30 124 52L116 82H168Q186 84 184 104L172 168Q168 184 150 184H62Z"' + st + '/>';
      } },
    'receipt': { name: 'Receipt', group: 'labels', tags: 'receipt paper bill ticket order', w: 200, h: 280, colors: ['#FFFFFF', '#D9D9D9'],
      draw: function (c) { return '<path fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="2" d="' + zigzag(200, 280, 8) + '"/><path d="M24 70H176M24 214H176" stroke="' + c[1] + '" stroke-width="2" stroke-dasharray="6 6"/>'; } },
    'ticket-stub': { name: 'Ticket stub', group: 'labels', tags: 'ticket stub coupon voucher label', w: 320, h: 140, colors: ['#FF5A1F'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="M12 4H308Q316 4 316 12V52A18 18 0 0 0 316 88V128Q316 136 308 136H12Q4 136 4 128V88A18 18 0 0 0 4 52V12Q4 4 12 4Z"/><path d="M236 16V124" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="6 8" opacity=".8"/>'; } },
    'tape': { name: 'Tape strip', group: 'labels', tags: 'tape washi masking strip scrapbook', w: 240, h: 70, colors: ['#F7E9B7'],
      draw: function (c) { return '<path fill="' + c[0] + '" opacity=".85" d="M6 10L18 4L30 12L44 4L60 10L234 6L228 18L236 30L226 42L236 56L230 66L52 62L38 68L26 60L10 66L4 54L12 40L2 26L10 18Z"/>'; } },
    'price-tag': { name: 'Price tag', group: 'labels', tags: 'price tag label sale swing tag', w: 240, h: 140, colors: ['#111111', '#FFFFFF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="M70 6H222Q234 6 234 18V122Q234 134 222 134H70L8 70Z"/><circle cx="52" cy="70" r="10" fill="' + c[1] + '"/>'; } },
    'speech-tail': { name: 'Bubble tail', group: 'social', tags: 'chat bubble tail speech', w: 60, h: 60, colors: ['#FFFFFF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="M2 2H44Q40 34 58 58Q22 54 2 30Z"/>'; } },
    'emoji-heart-eyes': { name: 'Heart-eyes face', group: 'social', tags: 'emoji heart eyes love face slider', w: 120, h: 120, colors: ['#FFCC33', '#E8243B', '#7A4A00'],
      draw: function (c) { return '<circle cx="60" cy="60" r="56" fill="' + c[0] + '"/><path fill="' + c[1] + '" d="' + heartPath(40, 50, 15) + '"/><path fill="' + c[1] + '" d="' + heartPath(80, 50, 15) + '"/><path d="M34 76Q60 104 86 76Z" fill="' + c[2] + '"/>'; } },
    'search-icon': { name: 'Search glass', group: 'social', tags: 'search magnifier find', w: 100, h: 100, colors: ['#8A8A8E'],
      draw: function (c) { return '<circle cx="42" cy="42" r="28" fill="none" stroke="' + c[0] + '" stroke-width="9"/><path d="M63 63L88 88" stroke="' + c[0] + '" stroke-width="10" stroke-linecap="round"/>'; } },
    'link-icon': { name: 'Link chain', group: 'social', tags: 'link chain url web', w: 100, h: 100, colors: ['#2F6BFF'],
      draw: function (c) { return '<path d="M44 56L56 44M38 70L28 80Q16 92 8 80Q-2 68 12 56L26 44M62 30L72 20Q84 8 92 20Q100 32 88 44L74 56" fill="none" stroke="' + c[0] + '" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'; } },
    'cursor-hand': { name: 'Pointer', group: 'social', tags: 'cursor pointer click tap arrow', w: 100, h: 120, colors: ['#FFFFFF', '#111111'],
      draw: function (c) { return '<path d="M14 8L86 66L52 70L70 106L56 112L38 76L14 98Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="6" stroke-linejoin="round"/>'; } },
    'sun': { name: 'Sun', group: 'doodles', tags: 'sun summer sunshine spf', w: 200, h: 200, colors: ['#FFB000'],
      draw: function (c) { var s = '<circle cx="100" cy="100" r="44" fill="' + c[0] + '"/>'; for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; s += '<path d="M' + r1(100 + Math.cos(a) * 60) + ' ' + r1(100 + Math.sin(a) * 60) + 'L' + r1(100 + Math.cos(a) * 92) + ' ' + r1(100 + Math.sin(a) * 92) + '" stroke="' + c[0] + '" stroke-width="10" stroke-linecap="round"/>'; } return s; } },
    'flower-daisy': { name: 'Daisy', group: 'doodles', tags: 'flower daisy retro happy groovy', w: 200, h: 200, colors: ['#FFFFFF', '#FFC234'],
      draw: function (c) { var s = ''; for (var i = 0; i < 8; i++) s += '<ellipse cx="100" cy="46" rx="26" ry="44" fill="' + c[0] + '" transform="rotate(' + i * 45 + ' 100 100)"/>'; return s + '<circle cx="100" cy="100" r="30" fill="' + c[1] + '"/>'; } },
    'drop': { name: 'Droplet', group: 'doodles', tags: 'drop water hydrate dewy serum', w: 120, h: 160, colors: ['#7CC8FF'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="M60 6C60 6 108 70 108 104A48 48 0 0 1 12 104C12 70 60 6 60 6Z"/><ellipse cx="42" cy="104" rx="9" ry="16" fill="#FFFFFF" opacity=".55"/>'; } },
    'leaf': { name: 'Leaf', group: 'doodles', tags: 'leaf natural plant organic vegan', w: 160, h: 160, colors: ['#3BB273'],
      draw: function (c) { return '<path fill="' + c[0] + '" d="M20 140C10 60 70 10 150 10C150 90 100 150 20 140Z"/><path d="M24 136C60 100 90 70 128 32" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".8"/>'; } }
  };
  var STICKERS = Object.keys(ART).map(function (id) { var a = ART[id]; return { id: id, name: a.name, group: a.group, tags: a.tags, w: a.w, h: a.h, colors: a.colors.slice() }; });
  function svg(id, opts) {
    var a = ART[id];
    if (!a) return '';
    var cols = a.colors.map(function (c, i) { return esc((opts && opts.colors && opts.colors[i]) || c); });
    return svgWrap(a.w, a.h, a.draw(cols));
  }

  /* ---------- Layers ---------- */
  var seq = 0;
  function nid(p, o) { return (o.id || p) + '-' + (++seq); }
  function T(o, id, text, x, y, w, h, s) {
    var l = { id: id, type: 'text', name: s.name || 'Text', text: text, x: r1(x), y: r1(y), w: r1(w), h: r1(h), font: s.f || 'Inter', weight: s.wt || 400, size: r1(s.s), color: s.c || '#111111', align: s.al || 'left', lineHeight: s.lh || 1.2 };
    if (s.ls) l.letterSpacing = r2(s.s * s.ls);
    if (s.up) l.uppercase = true;
    if (s.it) l.italic = true;
    if (s.fill) l.fill = s.fill;
    if (s.fit !== false) l.fit = 'shrink';
    if (s.tfx) l.tfx = s.tfx;
    if (s.rot) l.rotation = s.rot;
    return l;
  }
  function RR(id, x, y, w, h, rad, fill, o) {
    var l = { id: id, type: 'shape', shape: 'rounded-rectangle', name: (o && o.name) || 'Card', x: r1(x), y: r1(y), w: r1(w), h: r1(h), params: { radius: r1(rad) }, fill: typeof fill === 'string' ? { type: 'solid', color: fill } : fill };
    if (o && o.shadow) l.shadow = o.shadow;
    if (o && o.stroke) l.stroke = o.stroke;
    if (o && o.op != null) l.opacity = o.op;
    return l;
  }
  function S(id, art, x, y, w, h, colors, name, rot) {
    var l = { id: id, type: 'svg', name: name || ART[art].name, assetId: 'campaign:' + art, svg: svg(art, { colors: colors }), x: r1(x), y: r1(y), w: r1(w), h: r1(h) };
    if (rot) l.rotation = rot;
    return l;
  }
  function AV(id, x, y, d, photo) {
    var l = { id: id, type: 'image', name: 'Avatar', slot: true, x: r1(x), y: r1(y), w: r1(d), h: r1(d), mask: 'ellipse' };
    if (photo) l.src = photo;
    return l;
  }
  var THEMES = {
    light: { bg: '#FFFFFF', ink: '#111111', sub: '#6B6B70', shadow: { color: 'rgba(16,24,40,.16)', blur: 40, x: 0, y: 14 } },
    glass: { bg: 'rgba(255,255,255,.82)', ink: '#111111', sub: '#55555B', shadow: { color: 'rgba(16,24,40,.12)', blur: 36, x: 0, y: 12 } },
    dark: { bg: '#141416', ink: '#FFFFFF', sub: '#A1A1AA', shadow: { color: 'rgba(0,0,0,.35)', blur: 40, x: 0, y: 14 } }
  };

  /* Review card: avatar, name, five stars, a short quote. */
  function review(o) {
    var w = o.w || 520, k = w / 520, th = THEMES[o.theme || 'light'], x = o.x || 0, y = o.y || 0;
    var pad = 28 * k, av = 76 * k, qs = (o.qs || 25) * k, lines = Math.max(1, Math.ceil(String(o.quote || '').length / (o.cpl || 34)));
    var qh = Math.ceil(lines * qs * 1.32 * 1.04 + qs * 0.1);
    var h = pad * 2 + av + 18 * k + qh;
    var out = [RR(nid('review-card', o), x, y, w, h, 30 * k, th.bg, { shadow: th.shadow, name: 'Review card' }),
      AV(nid('review-avatar', o), x + pad, y + pad, av, o.photo),
      T(o, nid('review-name', o), o.name || 'Maya R.', x + pad + av + 18 * k, y + pad + 4 * k, w - pad * 2 - av - 18 * k, 34 * k, { s: 26 * k, wt: 700, c: th.ink, f: o.f || 'Inter', name: 'Name' }),
      S(nid('review-stars', o), 'stars-5', x + pad + av + 18 * k, y + pad + 44 * k, 150 * k, 30 * k, [o.star || '#FFB800'], 'Stars'),
      T(o, nid('review-quote', o), o.quote || 'My skin has never felt this calm. Obsessed.', x + pad, y + pad + av + 18 * k, w - pad * 2, qh, { s: qs, c: th.ink, f: o.qf || o.f || 'Inter', wt: o.qw || 500, lh: 1.32, name: 'Quote' })];
    if (o.verified !== false) out.splice(3, 0, S(nid('review-tick', o), 'verified', x + w - pad - 34 * k, y + pad + 4 * k, 34 * k, 34 * k, [o.tick || '#2F80FF', '#FFFFFF'], 'Verified'));
    if (o.rot) out.forEach(function (l) { l.rotation = o.rot; });
    return out;
  }
  /* Chat bubble: a rounded bubble with a tail and one or two lines of text. */
  function chat(o) {
    var w = o.w || 420, k = w / 420, x = o.x || 0, y = o.y || 0, bg = o.bg || '#FFFFFF', ink = o.ink || '#111111';
    var s = (o.s || 28) * k, lines = Math.max(1, Math.ceil(String(o.text || '').length / (o.cpl || 24)));
    var h = 26 * k * 2 + lines * s * 1.3;
    var right = o.side === 'right';
    var out = [RR(nid('chat-bubble', o), x, y, w, h, 34 * k, bg, { shadow: o.shadow === false ? null : { color: 'rgba(16,24,40,.14)', blur: 30, x: 0, y: 10 }, name: 'Chat bubble' }),
      S(nid('chat-tail', o), 'speech-tail', right ? x + w - 46 * k : x + 6 * k, y + h - 26 * k, 40 * k, 40 * k, [bg], 'Bubble tail'),
      T(o, nid('chat-text', o), o.text || 'Where has this been all my life?', x + 30 * k, y + 26 * k, w - 60 * k, lines * s * 1.3 + 2, { s: s, c: ink, f: o.f || 'Inter', wt: o.wt || 500, lh: 1.3, name: 'Message' })];
    if (right) out[1].flipX = true;
    return out;
  }
  /* "Ask me a question" box: a coloured head with an avatar, the prompt, and the answer field. */
  function question(o) {
    var w = o.w || 520, k = w / 520, x = o.x || 0, y = o.y || 0;
    var head = 150 * k, h = head + 120 * k;
    return [RR(nid('ask-card', o), x, y, w, h, 34 * k, '#FFFFFF', { shadow: { color: 'rgba(16,24,40,.18)', blur: 40, x: 0, y: 14 }, name: 'Question box' }),
      RR(nid('ask-head', o), x, y, w, head, 34 * k, { type: 'linear', colors: o.colors || ['#FF7A59', '#C84BFF'], angle: 0 }, { name: 'Header' }),
      AV(nid('ask-avatar', o), x + w / 2 - 36 * k, y - 36 * k, 72 * k, o.photo),
      T(o, nid('ask-title', o), o.title || 'Ask me a question', x + 30 * k, y + 56 * k, w - 60 * k, 70 * k, { s: 34 * k, wt: 700, c: '#FFFFFF', al: 'center', f: o.f || 'Inter', name: 'Prompt' }),
      RR(nid('ask-field', o), x + 26 * k, y + head + 22 * k, w - 52 * k, 76 * k, 20 * k, '#F2F2F4', { name: 'Answer field' }),
      T(o, nid('ask-hint', o), o.hint || 'Type something…', x + 26 * k, y + head + 42 * k, w - 52 * k, 38 * k, { s: 26 * k, c: '#8A8A8E', al: 'center', name: 'Hint' })];
  }
  /* Emoji slider: a question and a track with a heart-eyes knob. */
  function slider(o) {
    var w = o.w || 520, k = w / 520, x = o.x || 0, y = o.y || 0, h = 190 * k, v = o.value == null ? 0.72 : o.value;
    var tx = x + 36 * k, tw = w - 72 * k;
    return [RR(nid('slider-card', o), x, y, w, h, 34 * k, '#FFFFFF', { shadow: { color: 'rgba(16,24,40,.18)', blur: 40, x: 0, y: 14 }, name: 'Emoji slider' }),
      T(o, nid('slider-q', o), o.title || 'How glowy is your skin today?', x + 30 * k, y + 30 * k, w - 60 * k, 44 * k, { s: 30 * k, wt: 700, c: '#111111', al: 'center', f: o.f || 'Inter', name: 'Question' }),
      RR(nid('slider-track', o), tx, y + 118 * k, tw, 16 * k, 8 * k, '#ECECEE', { name: 'Track' }),
      RR(nid('slider-fill', o), tx, y + 118 * k, tw * v, 16 * k, 8 * k, { type: 'linear', colors: o.colors || ['#FF8A00', '#FF2E63'], angle: 0 }, { name: 'Track fill' }),
      S(nid('slider-knob', o), 'emoji-heart-eyes', tx + tw * v - 36 * k, y + 90 * k, 72 * k, 72 * k, null, 'Emoji')];
  }
  function pill(o, kind) {
    var w = o.w || 420, k = w / 420, x = o.x || 0, y = o.y || 0, h = 84 * k;
    var icon = kind === 'link' ? 'link-icon' : 'search-icon';
    var out = [RR(nid(kind + '-pill', o), x, y, w, h, h / 2, o.bg || '#FFFFFF', { shadow: { color: 'rgba(16,24,40,.16)', blur: 30, x: 0, y: 10 }, name: kind === 'link' ? 'Link sticker' : 'Search bar' }),
      S(nid(kind + '-icon', o), icon, x + 26 * k, y + 20 * k, 44 * k, 44 * k, [o.icon || (kind === 'link' ? '#2F6BFF' : '#8A8A8E')]),
      T(o, nid(kind + '-text', o), o.text || (kind === 'link' ? 'GLOWLAB.SHOP' : 'best sunscreen for everyday'), x + 86 * k, y + 22 * k, w - 112 * k, 40 * k, { s: 30 * k, wt: kind === 'link' ? 700 : 500, c: o.ink || (kind === 'link' ? '#2F6BFF' : '#3A3A3C'), f: o.f || 'Inter', name: kind === 'link' ? 'Link' : 'Search words', ls: kind === 'link' ? 0.02 : 0 })];
    return out;
  }
  /* @mention: a pill with gradient text. */
  function mention(o) {
    var w = o.w || 380, k = w / 380, x = o.x || 0, y = o.y || 0, h = 84 * k;
    return [RR(nid('mention-pill', o), x, y, w, h, 16 * k, '#FFFFFF', { shadow: { color: 'rgba(16,24,40,.16)', blur: 30, x: 0, y: 10 }, name: 'Mention' }),
      T(o, nid('mention-text', o), o.text || '@glowlab', x + 20 * k, y + 18 * k, w - 40 * k, 48 * k, { s: 38 * k, wt: 800, f: o.f || 'Inter', al: 'center', up: true, fill: { type: 'linear', colors: o.colors || ['#FF8A00', '#FF2E63', '#B44BFF'], angle: 0 }, c: '#FF2E63', name: 'Handle' })];
  }
  /* A wavy badge with words all the way round and a word or mark in the middle. */
  function badge(o) {
    var d = o.w || 300, k = d / 300, x = o.x || 0, y = o.y || 0;
    var art = o.art || 'wavy-badge';
    var out = [S(nid('badge-shape', o), art, x, y, d, d, o.colors || [o.bg || '#C6F432', o.ink || '#111111'], 'Badge'),
      T(o, nid('badge-ring', o), o.ring || 'GLOBAL STANDARD • SKINCARE • ', x + d * 0.08, y + d * 0.08, d * 0.84, d * 0.84, { s: (o.rs || 25) * k, wt: 700, c: o.ink || '#111111', f: o.f || 'Inter', al: 'center', fit: false, tfx: { ring: true }, ls: 0.04, name: 'Ring text' })];
    if (o.center) out.push(T(o, nid('badge-center', o), o.center, x + d * 0.24, y + d * 0.5 - (o.cs || 54) * k * (o.center.split('\n').length) * 0.55, d * 0.52, (o.cs || 54) * k * o.center.split('\n').length * 1.1, { s: (o.cs || 54) * k, wt: o.cw || 800, c: o.ink || '#111111', f: o.cf || o.f || 'Inter', al: 'center', lh: 1.0, name: 'Badge word' }));
    else if (o.mark) out.push(S(nid('badge-mark', o), o.mark, x + d * 0.34, y + d * 0.34, d * 0.32, d * 0.32, o.markColors || [o.ink || '#111111'], 'Mark'));
    if (o.rot) out.forEach(function (l) { l.rotation = o.rot; });
    return out;
  }
  /* A starburst sticker with one to three short lines. */
  function burst(o) {
    var d = o.w || 300, k = d / 300, x = o.x || 0, y = o.y || 0, n = String(o.text || 'SALE').split('\n').length;
    var s = (o.s || 56) * k;
    var out = [S(nid('burst-shape', o), o.art || 'starburst', x, y, d, d, [o.bg || '#FFD23F'], 'Burst'),
      T(o, nid('burst-text', o), o.text || 'UP TO\n50%\nOFF', x + d * 0.18, y + d / 2 - n * s * 1.0 * 0.52, d * 0.64, n * s * 1.04 + 4, { s: s, wt: o.wt || 900, c: o.ink || '#111111', f: o.f || 'Inter', al: 'center', lh: 1.0, name: 'Sticker words' })];
    if (o.rot) out.forEach(function (l) { l.rotation = o.rot; });
    return out;
  }
  /* A receipt sticker: a few mono lines and a total. */
  function receipt(o) {
    var w = o.w || 300, k = w / 300, x = o.x || 0, y = o.y || 0, h = w * 1.4;
    var lines = o.lines || ['ORDER #2048', 'DELIVERY      FREE', 'RETURNS     30 DAYS'];
    var out = [S(nid('receipt-paper', o), 'receipt', x, y, w, h, ['#FFFFFF', '#D4D4D8'], 'Receipt')];
    out.push(T(o, nid('receipt-head', o), o.title || 'THANK YOU', x + 24 * k, y + 30 * k, w - 48 * k, 50 * k, { s: 34 * k, wt: 700, f: 'Space Mono', al: 'center', c: '#111111', name: 'Receipt title' }));
    out.push(T(o, nid('receipt-lines', o), lines.join('\n'), x + 24 * k, y + 120 * k, w - 48 * k, lines.length * 22 * k * 1.5 + 6, { s: 22 * k, f: 'Space Mono', c: '#3A3A3C', lh: 1.5, name: 'Receipt lines' }));
    out.push(T(o, nid('receipt-total', o), o.total || 'TOTAL   1 DAY LEFT', x + 24 * k, y + h - 104 * k, w - 48 * k, 40 * k, { s: 26 * k, wt: 700, f: 'Space Mono', c: '#111111', name: 'Receipt total' }));
    if (o.rot) out.forEach(function (l) { l.rotation = o.rot; });
    return out;
  }
  var KINDS = { review: review, chat: chat, question: question, slider: slider, link: function (o) { return pill(o, 'link'); }, search: function (o) { return pill(o, 'search'); }, mention: mention, badge: badge, burst: burst, receipt: receipt };
  function part(kind, opts) { var f = KINDS[kind]; return f ? f(opts || {}) : []; }
  var PARTS = [
    { id: 'review-light', name: 'Review card', group: 'reviews', kind: 'review', tags: 'review testimonial rating stars card quote customer', opts: { w: 520 } },
    { id: 'review-dark', name: 'Review card, dark', group: 'reviews', kind: 'review', tags: 'review testimonial rating stars dark card', opts: { w: 520, theme: 'dark', name: 'Jon P.', quote: 'Ten out of ten. Already on my second bottle.' } },
    { id: 'review-glass', name: 'Review card, glass', group: 'reviews', kind: 'review', tags: 'review testimonial glass frosted card', opts: { w: 520, theme: 'glass', name: 'Ama K.', quote: 'Light, no white cast, smells like summer.' } },
    { id: 'chat-left', name: 'Chat bubble', group: 'reviews', kind: 'chat', tags: 'chat bubble message dm text speech', opts: { w: 420 } },
    { id: 'chat-right', name: 'Chat bubble, reply', group: 'reviews', kind: 'chat', tags: 'chat bubble reply message blue', opts: { w: 420, side: 'right', bg: '#2F6BFF', ink: '#FFFFFF', text: 'Back in stock this morning!' } },
    { id: 'question-box', name: 'Ask me a question', group: 'social', kind: 'question', tags: 'question box ask me anything q&a story sticker', opts: { w: 520 } },
    { id: 'emoji-slider', name: 'Emoji slider', group: 'social', kind: 'slider', tags: 'emoji slider poll rating story sticker', opts: { w: 520 } },
    { id: 'link-sticker', name: 'Link sticker', group: 'social', kind: 'link', tags: 'link url website shop story sticker', opts: { w: 420 } },
    { id: 'search-bar', name: 'Search bar', group: 'social', kind: 'search', tags: 'search bar google query find', opts: { w: 560 } },
    { id: 'mention', name: '@mention', group: 'social', kind: 'mention', tags: 'mention handle at tag username', opts: { w: 380 } },
    { id: 'badge-ring', name: 'Wavy badge with ring text', group: 'badges', kind: 'badge', tags: 'badge wavy circle ring text seal certified', opts: { w: 300, center: 'SPF\n50' } },
    { id: 'badge-mark', name: 'Badge with a mark', group: 'badges', kind: 'badge', tags: 'badge wavy circle ring text sparkle', opts: { w: 300, ring: 'NEW FORMULA • NEW FORMULA • ', mark: 'sparkle', bg: '#FF5A1F', ink: '#FFFFFF' } },
    { id: 'burst-sale', name: 'Sale burst', group: 'badges', kind: 'burst', tags: 'sale burst starburst discount price offer', opts: { w: 300 } },
    { id: 'receipt', name: 'Receipt sticker', group: 'labels', kind: 'receipt', tags: 'receipt order paper bill delivery', opts: { w: 300 } }
  ];
  return { svg: svg, stickers: STICKERS, part: part, parts: PARTS, kinds: Object.keys(KINDS), paths: { wavy: wavyPath, burst: burstPath, star: starPath, heart: heartPath, sparkle: sparklePath } };
});
