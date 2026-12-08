#!/usr/bin/env node
/* Original sticker artwork for Elements > Stickers (drawn for JustEdit, same licence as the project).
   Merges into assets/data/stickers.json: adds the new stickers, a category and a "main" colour per sticker
   (the colour that "Tint" swaps while the rest of the drawing keeps its colours), rebuilds the search index
   and the sticker count in assets/js/le-assets.js.
   Run: node scripts/stickers-more.js   (scripts/fetch-assets.js calls merge() too, so a rebuild keeps them). */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'assets', 'data', 'stickers.json');
const JS_PATH = path.join(ROOT, 'assets', 'js', 'le-assets.js');

const RED = '#E5484D', PINK = '#F472B6', PUR = '#7457F0', ROSE = '#E0668E', GOLD = '#E2B15A', CREAM = '#F2D594';
const BLUE = '#2F6BFF', SKY = '#5BC0F8', GRN = '#17A37A', ORG = '#F5822A', YEL = '#FFD23F', INK = '#110F17', WHT = '#FFFFFF';
const BRN = '#9A5B2E', TAN = '#F4D9A8';
const FONT = 'font-family="Arial, Helvetica, sans-serif" font-weight="800" text-anchor="middle"';

const r1 = (n) => Math.round(n * 10) / 10;
function star(cx, cy, R, r, n, rot) {
  let d = '';
  const a0 = (rot == null ? -90 : rot) * Math.PI / 180;
  for (let i = 0; i < n * 2; i++) {
    const a = a0 + i * Math.PI / n;
    const rad = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * rad) + ' ' + r1(cy + Math.sin(a) * rad);
  }
  return d + 'Z';
}
const sparkle = (cx, cy, R, k) => {
  k = k || 0.18;
  const r = R * k;
  return 'M' + cx + ' ' + (cy - R) + 'Q' + (cx + r) + ' ' + (cy - r) + ' ' + (cx + R) + ' ' + cy + 'Q' + (cx + r) + ' ' + (cy + r) + ' ' + cx + ' ' + (cy + R) +
    'Q' + (cx - r) + ' ' + (cy + r) + ' ' + (cx - R) + ' ' + cy + 'Q' + (cx - r) + ' ' + (cy - r) + ' ' + cx + ' ' + (cy - R) + 'Z';
};
const ln = (c, w) => ' fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"';
const T = (x, y, s, fill, str, extra) => '<text x="' + x + '" y="' + y + '" ' + FONT + ' font-size="' + s + '" fill="' + fill + '"' + (extra || '') + '>' + str + '</text>';
const HEART = 'M100 172C26 118 14 66 50 42c28-18 48 2 50 20 2-18 22-38 50-20 36 24 24 76-50 130z';
const face = (main, eyes, mouth, extra) =>
  '<circle cx="100" cy="100" r="90" fill="' + main + '"/><path d="M26 130a90 90 0 0 0 148 0 90 90 0 0 1-148 0z" fill="' + INK + '" opacity=".12"/>' +
  eyes + mouth + (extra || '');
const eyesDot = '<ellipse cx="68" cy="82" rx="10" ry="14" fill="' + INK + '"/><ellipse cx="132" cy="82" rx="10" ry="14" fill="' + INK + '"/><circle cx="71" cy="77" r="4" fill="' + WHT + '"/><circle cx="135" cy="77" r="4" fill="' + WHT + '"/>';

/* [id, width, height, category, tags, main colour, body] */
const ITEMS = [
  /* ---- sale and badges ---- */
  ['sale-badge-round', 200, 200, 'badges', 'sale badge round discount offer price', RED,
    '<path fill="' + RED + '" d="' + star(100, 100, 94, 84, 24) + '"/><circle cx="100" cy="100" r="68" fill="none" stroke="' + WHT + '" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>' + T(100, 118, 50, WHT, 'SALE')],
  ['hot-badge', 200, 220, 'badges', 'hot fire flame trending popular badge', ORG,
    '<path fill="' + ORG + '" d="M100 12c8 34 56 56 56 112 0 40-26 84-56 84s-56-44-56-84c0-24 12-38 24-52 2 18 10 28 18 30-6-34 2-64 14-90z"/><path fill="' + YEL + '" d="M100 120c6 20 34 34 34 62 0 18-14 28-34 28s-34-10-34-28c0-14 8-22 16-30 2 10 6 14 10 14-4-18 0-34 8-46z"/>' + T(100, 176, 26, RED, 'HOT')],
  ['new-star-badge', 200, 200, 'badges', 'new badge star burst arrival launch', YEL,
    '<path fill="' + YEL + '" d="' + star(100, 100, 96, 66, 12) + '"/><path fill="none" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round" d="' + star(100, 100, 96, 66, 12) + '"/>' + T(100, 120, 52, INK, 'NEW')],
  ['percent-off-burst', 200, 200, 'badges', 'percent off discount sale 50 offer burst', PUR,
    '<path fill="' + PUR + '" d="' + star(100, 100, 96, 80, 16) + '"/>' + T(100, 108, 56, WHT, '50%') + T(100, 142, 30, CREAM, 'OFF')],
  ['best-seller-rosette', 180, 230, 'badges', 'best seller rosette award top rated winner ribbon', GOLD,
    '<path fill="' + RED + '" d="M52 120l-24 98 40-22 28 28 10-96zM128 120l24 98-40-22-28 28-10-96z"/><path fill="' + GOLD + '" d="' + star(90, 90, 84, 72, 18) + '"/><circle cx="90" cy="90" r="58" fill="none" stroke="' + WHT + '" stroke-width="3"/><path fill="' + WHT + '" d="' + star(90, 88, 30, 13, 5) + '"/>'],
  ['free-shipping-label', 240, 90, 'badges', 'free shipping delivery label offer', GRN,
    '<rect x="6" y="10" width="228" height="70" rx="14" fill="' + GRN + '"/><rect x="14" y="18" width="212" height="54" rx="9" fill="none" stroke="' + WHT + '" stroke-width="2.5" stroke-dasharray="6 5"/>' + T(120, 54, 22, WHT, 'FREE SHIPPING')],
  ['limited-ribbon', 280, 90, 'badges', 'limited offer ribbon banner edition', PUR,
    '<path fill="' + PUR + '" d="M30 14h220v62H30z"/><path fill="#000" opacity=".22" d="M30 76l-24-4 14-26-14-26 24-6zM250 76l24-4-14-26 14-26-24-6z"/><path fill="#000" opacity=".28" d="M30 76l0 14 18-14zM250 76v14l-18-14z"/>' + T(140, 54, 22, CREAM, 'LIMITED OFFER')],
  ['hot-deal-tag', 220, 110, 'badges', 'hot deal tag price offer sale label', RED,
    '<path fill="' + RED + '" d="M30 12h172a10 10 0 0 1 10 10v66a10 10 0 0 1-10 10H30L6 55z"/><circle cx="34" cy="55" r="9" fill="' + WHT + '"/>' + T(128, 65, 26, WHT, 'HOT DEAL')],
  ['sold-out-stamp', 240, 120, 'badges', 'sold out stamp rubber grunge unavailable', RED,
    '<g transform="rotate(-8 120 60)"><rect x="10" y="20" width="220" height="80" rx="10" fill="none" stroke="' + RED + '" stroke-width="7"/><rect x="20" y="30" width="200" height="60" rx="5" fill="none" stroke="' + RED + '" stroke-width="2"/>' + T(120, 76, 32, RED, 'SOLD OUT') + '</g>'],

  /* ---- speech and thought bubbles ---- */
  ['bubble-oval', 220, 170, 'bubbles', 'speech bubble oval talk say chat comic', WHT,
    '<path fill="' + WHT + '" stroke="' + INK + '" stroke-width="6" stroke-linejoin="round" d="M110 12C54 12 12 42 12 80s42 68 98 68c10 0 20-1 28-3l50 20-14-38c18-12 34-28 34-47 0-38-44-68-100-68z"/>'],
  ['bubble-rounded-tail', 220, 170, 'bubbles', 'speech bubble rounded message chat text tail', PUR,
    '<path fill="' + PUR + '" d="M40 10h140a30 30 0 0 1 30 30v62a30 30 0 0 1-30 30h-84l-42 34 6-34h-20a30 30 0 0 1-30-30V40a30 30 0 0 1 30-30z"/>'],
  ['bubble-thought-cloud', 220, 200, 'bubbles', 'thought bubble cloud thinking idea dream', WHT,
    '<g fill="' + WHT + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"><path d="M60 128c-26 0-44-16-44-38s14-34 34-36c4-26 28-42 54-42 24 0 42 12 50 30 26-2 52 12 52 40s-22 46-48 46z" transform="translate(-4 8)"/><circle cx="62" cy="168" r="12"/><circle cx="36" cy="188" r="7"/></g>'],
  ['bubble-shout', 220, 190, 'bubbles', 'shout bubble yell loud exclaim jagged speech', YEL,
    '<path fill="' + YEL + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round" d="M110 8l20 30 34-14 6 36 36 6-18 32 22 26-34 10 4 36-36-8-18 30-24-26-30 20-10-34-36 2 10-34-30-18 28-22-14-34 36 4z"/>'],
  ['bubble-typing', 200, 120, 'bubbles', 'typing dots message chat bubble waiting three dots', SKY,
    '<path fill="' + SKY + '" d="M36 10h128a28 28 0 0 1 28 28v28a28 28 0 0 1-28 28H70l-34 22 6-22h-6A28 28 0 0 1 8 66V38a28 28 0 0 1 28-28z"/><circle cx="60" cy="52" r="10" fill="' + WHT + '"/><circle cx="100" cy="52" r="10" fill="' + WHT + '"/><circle cx="140" cy="52" r="10" fill="' + WHT + '"/>'],
  ['bubble-heart', 200, 190, 'bubbles', 'heart bubble love message speech valentine', ROSE,
    '<path fill="' + ROSE + '" d="M100 140C26 92 14 42 50 20c26-14 46 4 50 22 4-18 24-36 50-22 36 22 24 72-50 120z" transform="translate(0 -6)"/><path fill="' + ROSE + '" d="M72 128l-18 52 54-34z"/><path fill="' + WHT + '" opacity=".4" d="M54 40a22 22 0 0 1 22-10" stroke="' + WHT + '" stroke-width="6" stroke-linecap="round"/>'],
  ['comic-pow', 220, 200, 'bubbles', 'pow comic burst bang action hit', RED,
    '<path fill="' + YEL + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round" d="' + star(110, 100, 96, 52, 11, -80) + '"/><path fill="' + RED + '" d="' + star(110, 100, 74, 40, 11, -80) + '"/>' + T(110, 118, 50, WHT, 'POW!', ' stroke="' + INK + '" stroke-width="4" paint-order="stroke"')],
  ['comic-wow', 220, 200, 'bubbles', 'wow comic burst amazing surprise exclaim', BLUE,
    '<path fill="' + BLUE + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round" d="' + star(110, 100, 96, 58, 13, -90) + '"/>' + T(110, 118, 50, YEL, 'WOW!', ' stroke="' + INK + '" stroke-width="3" paint-order="stroke"')],

  /* ---- arrows, underlines and hand-drawn marks ---- */
  ['arrow-hand-straight', 240, 100, 'doodles', 'arrow hand drawn straight doodle point direction', INK,
    '<path' + ln(INK, 7) + ' d="M12 52c60-8 130-6 206-2"/><path' + ln(INK, 7) + ' d="M180 18c20 14 34 24 44 32-14 12-30 24-48 34"/>'],
  ['arrow-loop', 240, 140, 'doodles', 'arrow loop curly hand drawn doodle swirl', INK,
    '<path' + ln(INK, 6) + ' d="M12 120c50 8 100-10 104-50 4-40-52-40-52-8 0 30 56 34 98-6 12-12 20-26 24-40"/><path' + ln(INK, 6) + ' d="M168 34l22 8 6 24"/>'],
  ['arrow-down-curve', 120, 200, 'doodles', 'arrow down curved hand drawn doodle look below', INK,
    '<path' + ln(INK, 7) + ' d="M30 12c60 30 70 90 46 164"/><path' + ln(INK, 7) + ' d="M42 140l34 38 32-40"/>'],
  ['underline-wavy', 240, 50, 'doodles', 'underline wavy squiggle highlight emphasis hand drawn', PUR,
    '<path' + ln(PUR, 8) + ' d="M10 28c14-18 24-18 38 0s24 18 38 0 24-18 38 0 24 18 38 0 24-18 38 0 24 18 32 0"/>'],
  ['underline-double', 240, 50, 'doodles', 'underline double brush stroke emphasis marker', ROSE,
    '<path' + ln(ROSE, 8) + ' d="M10 16c70-8 150-8 220-2"/><path' + ln(ROSE, 6) + ' d="M24 36c60-6 120-6 188-2"/>'],
  ['circle-hand-rough', 200, 160, 'doodles', 'circle hand drawn ring highlight emphasize marker loop', RED,
    '<path' + ln(RED, 8) + ' d="M120 14C60 8 12 38 12 84c0 42 50 68 106 64 54-4 78-34 70-72C180 36 140 18 78 22"/>'],
  ['scribble-star', 160, 160, 'doodles', 'star scribble doodle hand drawn sketch favourite', YEL,
    '<path' + ln(YEL, 8) + ' d="M80 12l20 48 52 4-40 34 14 50-46-28-46 28 14-50-40-34 52-4z"/>'],
  ['cross-x-hand', 140, 140, 'doodles', 'cross x mark hand drawn no wrong cancel scribble', RED,
    '<path' + ln(RED, 12) + ' d="M18 22c36 28 70 56 104 96M124 18c-36 30-70 60-106 100"/>'],

  /* ---- stars and sparkles ---- */
  ['star-rounded', 180, 180, 'sparkles', 'star rounded favourite rating gold yellow', YEL,
    '<path fill="' + YEL + '" stroke="' + YEL + '" stroke-width="14" stroke-linejoin="round" d="' + star(90, 96, 66, 32, 5) + '"/><path fill="' + WHT + '" opacity=".5" d="M70 62l10-18 6 10z"/>'],
  ['sparkle-four-point', 160, 160, 'sparkles', 'sparkle four point twinkle shine glitter magic', GOLD,
    '<path fill="' + GOLD + '" d="' + sparkle(80, 80, 72, 0.14) + '"/>'],
  ['sparkle-trio', 200, 180, 'sparkles', 'sparkles three twinkle shine glitter magic stars', GOLD,
    '<path fill="' + GOLD + '" d="' + sparkle(90, 100, 66, 0.16) + '"/><path fill="' + GOLD + '" d="' + sparkle(160, 40, 30, 0.18) + '"/><path fill="' + GOLD + '" d="' + sparkle(152, 150, 22, 0.18) + '"/>'],
  ['star-outline-hand', 170, 170, 'sparkles', 'star outline hand drawn line favourite rating', INK,
    '<path' + ln(INK, 7) + ' d="M85 14l22 50 54 6-40 36 12 54-48-28-48 28 12-54-40-36 54-6z"/>'],
  ['shooting-star', 240, 140, 'sparkles', 'shooting star comet wish meteor night', YEL,
    '<path fill="' + SKY + '" opacity=".5" d="M16 118L150 52l-20 40z"/><path fill="' + SKY + '" opacity=".9" d="M60 122l90-44-10 24z"/><path fill="' + YEL + '" d="' + star(176, 56, 46, 20, 5, -80) + '"/>'],
  ['sparkle-burst-lines', 180, 180, 'sparkles', 'burst lines shine ray pop emphasis radiate', ORG,
    '<g' + ln(ORG, 9) + '><path d="M90 14v36M90 130v36M14 90h36M130 90h36M36 36l24 24M120 120l24 24M144 36l-24 24M60 120l-24 24"/></g>'],

  /* ---- hearts ---- */
  ['heart-solid', 200, 190, 'hearts', 'heart love valentine solid red romance', RED,
    '<path fill="' + RED + '" d="' + HEART + '"/><path d="M52 54c8-8 20-10 28-2" fill="none" stroke="' + WHT + '" stroke-width="9" stroke-linecap="round" opacity=".5"/>'],
  ['hearts-trio', 220, 200, 'hearts', 'hearts three love valentine cluster romance', PINK,
    '<path fill="' + PINK + '" d="' + HEART + '" transform="translate(30 56) scale(.74)"/><path fill="' + ROSE + '" d="' + HEART + '" transform="translate(110 4) scale(.5)"/><path fill="' + RED + '" d="' + HEART + '" transform="translate(120 100) scale(.44)"/>'],
  ['heart-hand-drawn', 200, 180, 'hearts', 'heart outline hand drawn love line doodle', RED,
    '<path' + ln(RED, 9) + ' d="M100 164C30 114 14 64 48 40c26-16 46 4 52 22 6-18 28-38 54-22 32 22 18 72-54 124z"/>'],
  ['heart-arrow', 220, 190, 'hearts', 'heart arrow cupid love valentine pierced', RED,
    '<path fill="' + RED + '" d="' + HEART + '" transform="translate(10 4)"/><path' + ln(INK, 7) + ' d="M24 160L196 22"/><path fill="' + INK + '" d="M196 22l-26 2 10 8 2 14zM24 160l-14-4 6-14 6 6 10-2zM38 150l-18-6 4-8z"/>'],
  ['heart-balloon', 160, 230, 'hearts', 'heart balloon love valentine party string', ROSE,
    '<path fill="' + ROSE + '" d="M80 150C22 108 10 62 38 40c22-14 38 2 42 16 4-14 20-30 42-16 28 22 16 68-42 110z" transform="translate(0 -6)"/><path d="M80 154l-6 12h12z" fill="' + ROSE + '"/><path' + ln(INK, 3) + ' d="M80 168c-14 16 14 30 0 58"/>'],

  /* ---- faces (emoji-ish) ---- */
  ['face-smile', 200, 200, 'faces', 'smile happy face emoji joy cheerful', YEL,
    face(YEL, eyesDot, '<path' + ln(INK, 8) + ' d="M56 118c14 34 74 34 88 0"/>')],
  ['face-wink', 200, 200, 'faces', 'wink face emoji flirt playful', YEL,
    face(YEL, '<ellipse cx="68" cy="82" rx="10" ry="14" fill="' + INK + '"/><path' + ln(INK, 8) + ' d="M112 86c8-10 20-10 28 0"/>', '<path' + ln(INK, 8) + ' d="M56 118c14 34 74 34 88 0"/>')],
  ['face-love', 200, 200, 'faces', 'love face emoji heart eyes adore crush', YEL,
    face(YEL, '<path fill="' + RED + '" d="' + HEART + '" transform="translate(40 58) scale(.25)"/><path fill="' + RED + '" d="' + HEART + '" transform="translate(110 58) scale(.25)"/>', '<path' + ln(INK, 8) + ' d="M56 118c14 34 74 34 88 0"/>')],
  ['face-cool', 200, 200, 'faces', 'cool face emoji sunglasses awesome', YEL,
    face(YEL, '<path fill="' + INK + '" d="M30 70h140v14c0 20-14 30-34 30s-28-12-30-22h-12c-2 10-12 22-30 22s-34-10-34-30z"/>', '<path' + ln(INK, 8) + ' d="M60 128c14 26 66 26 80 0"/>')],
  ['face-laugh', 200, 200, 'faces', 'laugh tears joy face emoji lol funny', YEL,
    face(YEL, '<path' + ln(INK, 8) + ' d="M46 90c10-16 24-16 32 0M122 90c8-16 22-16 32 0"/><path fill="' + SKY + '" d="M40 102c-14 14-14 26-2 28 12-2 14-16 2-28zM160 102c14 14 14 26 2 28-12-2-14-16-2-28z"/>', '<path fill="' + INK + '" d="M50 116h100c0 36-24 52-50 52s-50-16-50-52z"/><path fill="' + RED + '" d="M72 152c14-12 42-12 56 0-8 10-48 10-56 0z"/>')],
  ['face-sad', 200, 200, 'faces', 'sad face emoji unhappy cry down upset', YEL,
    face(YEL, eyesDot + '<path fill="' + SKY + '" d="M56 112c-10 14-8 24 2 24s12-14-2-24z"/>', '<path' + ln(INK, 8) + ' d="M60 148c12-22 68-22 80 0"/>')],
  ['face-surprised', 200, 200, 'faces', 'surprised shock face emoji wow omg amazed', YEL,
    face(YEL, eyesDot, '<ellipse cx="100" cy="144" rx="16" ry="22" fill="' + INK + '"/><path' + ln(INK, 6) + ' d="M46 56c10-10 24-12 34-8M154 56c-10-10-24-12-34-8"/>')],
  ['face-angry', 200, 200, 'faces', 'angry face emoji mad rage grumpy', RED,
    face(RED, '<ellipse cx="68" cy="94" rx="9" ry="12" fill="' + INK + '"/><ellipse cx="132" cy="94" rx="9" ry="12" fill="' + INK + '"/><path' + ln(INK, 9) + ' d="M42 62l44 16M158 62l-44 16"/>', '<path' + ln(INK, 8) + ' d="M60 150c12-20 68-20 80 0"/>')],

  /* ---- weather ---- */
  ['weather-sun', 200, 200, 'weather', 'sun sunny summer weather hot day shine', YEL,
    '<g' + ln(ORG, 10) + '><path d="M100 10v26M100 164v26M10 100h26M164 100h26M36 36l18 18M146 146l18 18M164 36l-18 18M54 146l-18 18"/></g><circle cx="100" cy="100" r="46" fill="' + YEL + '"/><circle cx="100" cy="100" r="46" fill="none" stroke="' + ORG + '" stroke-width="5"/>'],
  ['weather-cloud', 220, 150, 'weather', 'cloud cloudy sky weather fluffy', SKY,
    '<path fill="' + SKY + '" d="M58 134a42 42 0 0 1-4-84 56 56 0 0 1 106-2 44 44 0 0 1 8 86z"/><path fill="' + WHT + '" opacity=".35" d="M60 62c10-16 30-22 48-14"  stroke="' + WHT + '" stroke-width="8" stroke-linecap="round"/>'],
  ['weather-rain', 220, 200, 'weather', 'rain rainy cloud weather storm drops wet', BLUE,
    '<path fill="#8C9BB5" d="M58 118a40 40 0 0 1-4-80 54 54 0 0 1 102-2 42 42 0 0 1 8 82z"/><g' + ln(BLUE, 9) + '><path d="M70 140l-10 30M104 140l-10 30M138 140l-10 30M88 176l-8 20M122 176l-8 20"/></g>'],
  ['weather-rainbow', 240, 140, 'weather', 'rainbow colourful sky pride weather happy', RED,
    '<g fill="none" stroke-width="16"><path stroke="' + RED + '" d="M24 128a96 96 0 0 1 192 0"/><path stroke="' + ORG + '" d="M40 128a80 80 0 0 1 160 0"/><path stroke="' + YEL + '" d="M56 128a64 64 0 0 1 128 0"/><path stroke="' + GRN + '" d="M72 128a48 48 0 0 1 96 0"/><path stroke="' + BLUE + '" d="M88 128a32 32 0 0 1 64 0"/></g>'],
  ['weather-snowflake', 200, 200, 'weather', 'snowflake snow winter cold ice christmas frost', SKY,
    '<g' + ln(SKY, 9) + '><path d="M100 12v176M24 56l152 88M24 144l152-88"/><path d="M84 28l16 16 16-16M84 172l16-16 16 16M30 76l22 4-4-22M170 124l-22-4 4 22M30 124l22-4-4 22M170 76l-22 4 4-22"/></g>'],
  ['weather-lightning', 140, 220, 'weather', 'lightning bolt thunder storm electric power energy', YEL,
    '<path fill="' + YEL + '" stroke="' + ORG + '" stroke-width="6" stroke-linejoin="round" d="M84 8L18 120h44l-14 92 78-124H80l24-80z"/>'],
  ['weather-moon-stars', 200, 200, 'weather', 'moon night stars crescent sleep dream sky', GOLD,
    '<path fill="' + GOLD + '" d="M120 16a88 88 0 1 0 68 130A76 76 0 0 1 120 16z"/><path fill="' + YEL + '" d="' + star(150, 52, 16, 7, 5) + '"/><path fill="' + YEL + '" d="' + sparkle(176, 100, 14, 0.2) + '"/>'],

  /* ---- food ---- */
  ['food-pizza', 200, 200, 'food', 'pizza slice food cheese pepperoni italian', ORG,
    '<path fill="' + TAN + '" d="M100 190L18 40c50-30 114-30 164 0z"/><path fill="' + ORG + '" d="M30 48c44-22 96-22 140 0l-6 12c-40-18-88-18-128 0z"/><circle cx="84" cy="80" r="14" fill="' + RED + '"/><circle cx="124" cy="94" r="12" fill="' + RED + '"/><circle cx="100" cy="132" r="11" fill="' + RED + '"/><circle cx="66" cy="62" r="5" fill="' + GRN + '"/>'],
  ['food-burger', 200, 180, 'food', 'burger hamburger food fast food lunch cheeseburger', ORG,
    '<path fill="' + ORG + '" d="M20 80a80 62 0 0 1 160 0z"/><rect x="14" y="92" width="172" height="18" rx="9" fill="' + GRN + '"/><path fill="' + YEL + '" d="M18 110h164l-18 20-18-14-18 14-18-14-18 14-18-14-18 14z"/><rect x="16" y="126" width="168" height="22" rx="11" fill="' + BRN + '"/><path fill="' + ORG + '" d="M20 152h160a20 20 0 0 1-20 20H40a20 20 0 0 1-20-20z"/><g fill="' + CREAM + '"><ellipse cx="70" cy="50" rx="7" ry="3"/><ellipse cx="110" cy="38" rx="7" ry="3"/><ellipse cx="134" cy="58" rx="7" ry="3"/></g>'],
  ['food-ice-cream', 150, 220, 'food', 'ice cream cone dessert sweet summer treat', PINK,
    '<path fill="' + TAN + '" d="M30 100h90L75 212z"/><path d="M48 104l40 90M72 104l-12 70M96 104l-34 70M100 112l-40 80" stroke="' + BRN + '" stroke-width="3" opacity=".4"/><circle cx="75" cy="68" r="52" fill="' + PINK + '"/><path fill="' + PINK + '" d="M22 90a16 16 0 0 0 30 10 14 14 0 0 0 24 4 14 14 0 0 0 24-4 16 16 0 0 0 28-10z"/><circle cx="75" cy="16" r="10" fill="' + RED + '"/>'],
  ['food-coffee', 200, 180, 'food', 'coffee cup tea mug hot drink cafe morning', BRN,
    '<path fill="' + WHT + '" stroke="' + INK + '" stroke-width="5" d="M24 70h124v52c0 28-22 48-48 48h-28c-30 0-48-20-48-48z"/><path fill="none" stroke="' + INK + '" stroke-width="12" d="M148 82h14a18 18 0 0 1 0 36h-18"/><path fill="' + BRN + '" d="M30 76h112v12c-36 10-76 10-112 0z"/><path' + ln(GRY(), 5) + ' d="M60 54c-10-14 10-18 0-32M92 54c-10-14 10-18 0-32M124 54c-10-14 10-18 0-32"/>'],
  ['food-cupcake', 180, 200, 'food', 'cupcake muffin dessert sweet bakery birthday', PINK,
    '<path fill="' + TAN + '" d="M30 100h120l-14 90H44z"/><path d="M56 104l6 84M90 104v84M124 104l-6 84" stroke="' + BRN + '" stroke-width="3" opacity=".35"/><path fill="' + PINK + '" d="M20 104c-8-30 22-34 28-56 6-24 34-30 48-14 22-4 42 14 38 34 14 8 22 18 18 36z"/><circle cx="92" cy="22" r="11" fill="' + RED + '"/>'],
  ['food-donut', 200, 200, 'food', 'donut doughnut sweet dessert sprinkles glaze', PINK,
    '<circle cx="100" cy="100" r="86" fill="' + TAN + '"/><path fill="' + PINK + '" d="M100 28c-40 0-72 32-72 72s32 72 72 72 72-32 72-72-32-72-72-72zm0 50a22 22 0 1 1 0 44 22 22 0 0 1 0-44z" fill-rule="evenodd"/><g' + ln(YEL, 7) + '><path d="M60 62l10-6M138 56l8 8M156 110l-4 12M50 120l8 8M104 154l10-4"/></g><g' + ln(SKY, 7) + '><path d="M90 40l-8 10M150 84l10 2M64 150l-2-12"/></g>'],
  ['food-watermelon', 220, 140, 'food', 'watermelon fruit summer slice fresh juicy', RED,
    '<path fill="' + GRN + '" d="M10 30h200c0 62-44 106-100 106S10 92 10 30z"/><path fill="' + WHT + '" d="M22 30h176c0 52-38 90-88 90S22 82 22 30z"/><path fill="' + RED + '" d="M32 30h156c0 44-32 76-78 76S32 74 32 30z"/><g fill="' + INK + '"><ellipse cx="76" cy="58" rx="4" ry="7"/><ellipse cx="110" cy="70" rx="4" ry="7"/><ellipse cx="144" cy="58" rx="4" ry="7"/></g>'],

  /* ---- celebration ---- */
  ['party-birthday-cake', 200, 210, 'celebrate', 'birthday cake candles party celebration happy', PINK,
    '<rect x="26" y="100" width="148" height="86" rx="12" fill="' + PINK + '"/><path fill="' + WHT + '" d="M26 112a12 12 0 0 1 12-12h124a12 12 0 0 1 12 12v8c-10 14-20 14-26 0-6 14-18 14-24 0-6 14-18 14-24 0-6 14-18 14-24 0-6 14-16 14-26 0z"/><rect x="18" y="182" width="164" height="16" rx="8" fill="' + PUR + '"/><g fill="' + SKY + '"><rect x="58" y="70" width="12" height="30" rx="3"/><rect x="94" y="64" width="12" height="36" rx="3"/><rect x="130" y="70" width="12" height="30" rx="3"/></g><g fill="' + YEL + '"><path d="M64 38c8 10 8 20 0 26-8-6-8-16 0-26zM100 32c8 10 8 20 0 26-8-6-8-16 0-26zM136 38c8 10 8 20 0 26-8-6-8-16 0-26z"/></g>'],
  ['party-balloon', 150, 230, 'celebrate', 'balloon party birthday celebrate float string', RED,
    '<path fill="' + RED + '" d="M75 8c-40 0-62 30-62 64 0 38 30 70 62 76 32-6 62-38 62-76 0-34-22-64-62-64z"/><path d="M75 148l-10 14h20z" fill="' + RED + '"/><path d="M44 40c8-12 22-18 34-16" fill="none" stroke="' + WHT + '" stroke-width="7" stroke-linecap="round" opacity=".55"/><path' + ln(INK, 3) + ' d="M75 164c-14 16 14 30 0 64"/>'],
  ['party-hat', 160, 200, 'celebrate', 'party hat birthday cone celebration', PUR,
    '<path fill="' + PUR + '" d="M80 14L140 176H20z"/><path fill="' + YEL + '" d="M62 76l56 0 12 34H50z"/><circle cx="80" cy="16" r="14" fill="' + PINK + '"/><path d="M14 176a66 12 0 0 1 132 0z" fill="' + PINK + '"/><circle cx="80" cy="132" r="7" fill="' + WHT + '"/><circle cx="58" cy="152" r="6" fill="' + YEL + '"/><circle cx="104" cy="150" r="6" fill="' + SKY + '"/>'],
  ['party-gift-box', 200, 200, 'celebrate', 'gift present box ribbon surprise birthday holiday', RED,
    '<rect x="26" y="84" width="148" height="104" rx="8" fill="' + RED + '"/><rect x="16" y="58" width="168" height="38" rx="8" fill="' + ROSE + '"/><rect x="86" y="58" width="28" height="130" fill="' + YEL + '"/><path fill="' + YEL + '" d="M100 58c-10-34-50-44-54-22-2 14 20 22 54 22zM100 58c10-34 50-44 54-22 2 14-20 22-54 22z"/>'],
  ['party-popper', 200, 200, 'celebrate', 'party popper confetti celebrate cracker congratulations', ORG,
    '<path fill="' + ORG + '" d="M14 188L46 78l76 76z"/><path fill="' + YEL + '" d="M30 136l22 -2 38 38-18 4z" opacity=".8"/><g fill="' + PINK + '"><rect x="110" y="30" width="14" height="14" rx="3" transform="rotate(20 117 37)"/><rect x="150" y="70" width="12" height="12" rx="3" transform="rotate(-15 156 76)"/></g><g fill="' + SKY + '"><circle cx="150" cy="30" r="7"/><circle cx="178" cy="110" r="6"/><rect x="82" y="22" width="12" height="12" rx="3" transform="rotate(40 88 28)"/></g><g' + ln(GRN, 5) + '><path d="M108 78c10-16 28-14 30-34M126 98c20-6 26-22 44-22"/></g>'],
  ['wedding-rings', 200, 160, 'celebrate', 'wedding rings marriage engagement love couple diamond', GOLD,
    '<circle cx="74" cy="104" r="44" fill="none" stroke="' + GOLD + '" stroke-width="12"/><circle cx="126" cy="104" r="44" fill="none" stroke="' + CREAM + '" stroke-width="12"/><path fill="' + SKY + '" d="M126 14l16 14-16 22-16-22z"/><path fill="' + WHT + '" opacity=".55" d="M126 14l-16 14h32z"/>'],
  ['wedding-couple-hearts', 200, 180, 'celebrate', 'wedding hearts couple love marriage interlocked', ROSE,
    '<path fill="' + ROSE + '" d="' + HEART + '" transform="translate(0 20) scale(.62)"/><path fill="' + RED + '" d="' + HEART + '" transform="translate(76 34) scale(.62)" opacity=".92"/>'],
  ['diwali-diya', 220, 160, 'celebrate', 'diwali diya lamp deepavali festival light india oil', ORG,
    '<path fill="' + ORG + '" d="M10 70h200c0 50-44 84-100 84S10 120 10 70z"/><path fill="' + GOLD + '" d="M22 70h176c-6 30-40 52-88 52S28 100 22 70z"/><path fill="' + YEL + '" d="M110 10c22 26 20 46 0 56-20-10-22-30 0-56z"/><path fill="' + ORG + '" d="M110 34c8 10 8 18 0 24-8-6-8-14 0-24z"/><circle cx="46" cy="96" r="5" fill="' + RED + '"/><circle cx="110" cy="110" r="5" fill="' + RED + '"/><circle cx="174" cy="96" r="5" fill="' + RED + '"/>'],
  ['diwali-rangoli', 200, 200, 'celebrate', 'rangoli diwali festival pattern india flower kolam', PINK,
    '<g fill="' + PINK + '"><ellipse cx="100" cy="44" rx="20" ry="40"/><ellipse cx="100" cy="156" rx="20" ry="40"/><ellipse cx="44" cy="100" rx="40" ry="20"/><ellipse cx="156" cy="100" rx="40" ry="20"/></g><g fill="' + ORG + '"><ellipse cx="60" cy="60" rx="14" ry="30" transform="rotate(-45 60 60)"/><ellipse cx="140" cy="60" rx="14" ry="30" transform="rotate(45 140 60)"/><ellipse cx="60" cy="140" rx="14" ry="30" transform="rotate(45 60 140)"/><ellipse cx="140" cy="140" rx="14" ry="30" transform="rotate(-45 140 140)"/></g><circle cx="100" cy="100" r="26" fill="' + YEL + '"/><circle cx="100" cy="100" r="12" fill="' + PUR + '"/>'],
  ['holi-colour-splash', 200, 200, 'celebrate', 'holi colour color splash festival paint powder gulal india spring', PINK,
    '<path fill="' + PINK + '" d="M100 20c14 0 18 20 30 24 14 4 34-6 42 8s-8 28-4 42c4 12 22 18 16 34s-26 12-36 22c-8 10-4 30-20 34s-24-14-38-16c-14-2-32 10-44-2s0-30-4-44c-4-14-26-18-22-34s26-12 34-24c8-12 0-30 16-36s26 10 30-8z"/><circle cx="60" cy="70" r="26" fill="' + YEL + '"/><circle cx="140" cy="62" r="22" fill="' + SKY + '"/><circle cx="148" cy="140" r="28" fill="' + GRN + '"/><circle cx="64" cy="142" r="22" fill="' + ORG + '"/><circle cx="100" cy="104" r="20" fill="' + PUR + '"/>'],
  ['eid-crescent-star', 200, 200, 'celebrate', 'eid ramadan crescent moon star islamic festival mubarak', GOLD,
    '<path fill="' + GOLD + '" d="M118 16a86 86 0 1 0 62 140A70 70 0 0 1 118 16z"/><path fill="' + GOLD + '" d="' + star(142, 82, 30, 13, 5) + '"/>'],
  ['eid-lantern', 140, 230, 'celebrate', 'lantern fanous eid ramadan lamp islamic festival light', GOLD,
    '<path' + ln(GOLD, 6) + ' d="M70 6v24"/><path fill="' + GOLD + '" d="M50 30h40l-8 18H58z"/><path fill="' + ORG + '" d="M58 48h24c24 14 38 40 38 70 0 20-10 40-26 52H46c-16-12-26-32-26-52 0-30 14-56 38-70z"/><path fill="' + YEL + '" d="M70 60c18 12 28 34 28 58s-10 40-28 50c-18-10-28-26-28-50s10-46 28-58z"/><rect x="38" y="170" width="64" height="16" rx="5" fill="' + GOLD + '"/><path fill="' + GOLD + '" d="M52 186h36l-8 34H60z"/>'],
  ['xmas-tree', 180, 220, 'celebrate', 'christmas tree xmas holiday pine festive winter', GRN,
    '<rect x="76" y="176" width="28" height="36" rx="3" fill="' + BRN + '"/><path fill="' + GRN + '" d="M90 10l56 70h-24l40 50h-34l34 50H18l34-50H18l40-50H34z"/><path fill="' + YEL + '" d="' + star(90, 18, 16, 7, 5) + '"/><circle cx="70" cy="110" r="7" fill="' + RED + '"/><circle cx="112" cy="136" r="7" fill="' + SKY + '"/><circle cx="64" cy="164" r="7" fill="' + YEL + '"/><circle cx="104" cy="70" r="6" fill="' + PINK + '"/>'],
  ['xmas-candy-cane', 150, 220, 'celebrate', 'candy cane christmas xmas sweet holiday stripe', RED,
    '<path' + ln(WHT, 30) + ' d="M50 208V80a40 40 0 1 1 80 0"/><path fill="none" stroke="' + RED + '" stroke-width="30" stroke-dasharray="20 22" stroke-linecap="butt" d="M50 208V80a40 40 0 1 1 80 0"/>'],
  ['festival-fireworks', 220, 200, 'celebrate', 'fireworks celebration new year festival night sparkle diwali', PUR,
    '<g' + ln(PUR, 6) + '><path d="M80 80V34M80 80L48 48M80 80L34 80M80 80l32-32M80 80h46M80 80l32 32M80 80l-32 32M80 80v46"/></g><g' + ln(ORG, 6) + '><path d="M160 130v-30M160 130l-20-20M160 130h-34M160 130l20-20M160 130h30M160 130l20 20M160 130l-20 20M160 130v34"/></g><circle cx="80" cy="80" r="8" fill="' + YEL + '"/><circle cx="160" cy="130" r="7" fill="' + YEL + '"/><circle cx="190" cy="40" r="5" fill="' + PINK + '"/><circle cx="30" cy="150" r="5" fill="' + SKY + '"/>'],
  ['congrats-banner', 260, 130, 'celebrate', 'congratulations congrats banner ribbon celebrate well done', PUR,
    '<path fill="' + PUR + '" d="M22 30h216v58H22z"/><path fill="#000" opacity=".2" d="M22 88l-16-6 12-24-12-24 16-4zM238 88l16-6-12-24 12-24-16-4z"/>' + T(130, 70, 30, CREAM, 'CONGRATS!', ' letter-spacing="1"') + '<path fill="' + YEL + '" d="' + star(40, 108, 12, 5, 5) + '"/><path fill="' + PINK + '" d="' + star(130, 112, 12, 5, 5) + '"/><path fill="' + SKY + '" d="' + star(220, 108, 12, 5, 5) + '"/>'],
  ['happy-birthday-text', 260, 130, 'celebrate', 'happy birthday text banner greeting celebrate party', PINK,
    '<rect x="6" y="20" width="248" height="90" rx="18" fill="' + PINK + '"/>' + T(130, 62, 30, WHT, 'HAPPY') + T(130, 96, 32, YEL, 'BIRTHDAY')],

  /* ---- social ---- */
  ['social-like-thumb', 200, 200, 'social', 'like thumbs up social approve good facebook react', BLUE,
    '<path fill="' + BLUE + '" d="M12 90h42v98H12z"/><path fill="' + BLUE + '" d="M66 92l34-64c6-12 26-8 26 8v34h46c14 0 22 12 20 24l-14 70c-2 10-10 16-20 16H66z"/>'],
  ['social-follow-button', 220, 90, 'social', 'follow button social plus add friend subscribe profile', PUR,
    '<rect x="6" y="12" width="208" height="66" rx="33" fill="' + PUR + '"/><circle cx="46" cy="45" r="16" fill="' + WHT + '"/><path' + ln(PUR, 5) + ' d="M46 36v18M37 45h18"/>' + T(134, 56, 28, WHT, 'FOLLOW')],
  ['social-subscribe-button', 260, 90, 'social', 'subscribe button youtube channel bell social video', RED,
    '<rect x="6" y="12" width="248" height="66" rx="14" fill="' + RED + '"/><path fill="' + WHT + '" d="M42 28l26 17-26 17z"/>' + T(160, 56, 26, WHT, 'SUBSCRIBE')],
  ['social-bell', 170, 200, 'social', 'bell notification alert ring social reminder', YEL,
    '<path fill="' + YEL + '" stroke="' + ORG + '" stroke-width="6" stroke-linejoin="round" d="M85 14c-8 0-14 6-14 12-26 8-40 28-40 56 0 34-8 46-20 58h148c-12-12-20-24-20-58 0-28-14-48-40-56 0-6-6-12-14-12z"/><path fill="' + ORG + '" d="M62 154a23 23 0 0 0 46 0z"/>'],
  ['social-share-arrow', 200, 180, 'social', 'share arrow forward send social repost', GRN,
    '<path fill="' + GRN + '" d="M104 14l86 70-86 70v-42c-52 0-82 18-96 46 4-62 36-100 96-106z"/>'],
  ['social-comment-bubble', 200, 180, 'social', 'comment chat message reply social bubble talk', SKY,
    '<path fill="' + SKY + '" d="M40 12h120a28 28 0 0 1 28 28v66a28 28 0 0 1-28 28H90l-44 34 6-34h-12a28 28 0 0 1-28-28V40a28 28 0 0 1 28-28z"/><g fill="' + WHT + '"><rect x="42" y="48" width="116" height="10" rx="5"/><rect x="42" y="72" width="80" height="10" rx="5"/></g>'],
  ['social-hashtag', 180, 180, 'social', 'hashtag tag trending social topic number sign', PUR,
    '<g' + ln(PUR, 15) + '><path d="M72 24L56 156M128 24l-16 132M30 66h132M20 114h132"/></g>'],

  /* ---- tape and washi ---- */
  ['tape-washi-dots', 240, 70, 'tape', 'washi tape dots polka scrapbook decorative strip', PINK,
    '<path fill="' + PINK + '" opacity=".92" d="M10 12l8 8-6 8 8 8-6 8 8 8-8 8H230l-8-8 6-8-8-8 6-8-8-8 8-8z" transform="translate(0 -2)"/><g fill="' + WHT + '" opacity=".85"><circle cx="50" cy="35" r="6"/><circle cx="90" cy="35" r="6"/><circle cx="130" cy="35" r="6"/><circle cx="170" cy="35" r="6"/><circle cx="210" cy="35" r="6"/></g>'],
  ['tape-washi-stripes', 240, 70, 'tape', 'washi tape stripes diagonal scrapbook decorative', SKY,
    '<g transform="rotate(-3 120 35)"><rect x="8" y="12" width="224" height="46" fill="' + SKY + '" opacity=".92"/><g stroke="' + WHT + '" stroke-width="8" opacity=".7"><path d="M24 58l26-46M60 58l26-46M96 58l26-46M132 58l26-46M168 58l26-46M204 58l26-46"/></g><path d="M8 12l6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4" fill="none" stroke="' + SKY + '" stroke-width="2"/></g>'],
  ['tape-masking', 240, 70, 'tape', 'masking tape paper beige sticky strip torn', TAN,
    '<path fill="' + TAN + '" opacity=".95" d="M6 14l10 6-8 8 10 6-8 8 10 6-10 8h206l-10-8 8-6-10-8 8-6-10-8 10-6z"/><path d="M30 34h180" stroke="' + BRN + '" stroke-width="2" opacity=".25" stroke-dasharray="4 6"/>'],
  ['tape-cross-pair', 200, 140, 'tape', 'tape cross pair pinned photo hold scrapbook x', YEL,
    '<g transform="rotate(34 100 70)"><rect x="20" y="52" width="160" height="36" fill="' + YEL + '" opacity=".92"/></g><g transform="rotate(-34 100 70)"><rect x="20" y="52" width="160" height="36" fill="' + ORG + '" opacity=".88"/></g>'],

  /* ---- paper notes ---- */
  ['note-sticky-yellow', 200, 200, 'notes', 'sticky note post it memo reminder paper yellow', YEL,
    '<path fill="#000" opacity=".12" d="M22 30h170l-8 168H30z"/><path fill="' + YEL + '" d="M14 14h172v146l-30 30H14z"/><path fill="#000" opacity=".15" d="M156 190v-30h30z"/>'],
  ['note-lined-paper', 200, 220, 'notes', 'lined paper notebook page note write ruled school', WHT,
    '<rect x="14" y="10" width="172" height="200" rx="6" fill="' + WHT + '" stroke="' + INK + '" stroke-opacity=".25" stroke-width="3"/><g stroke="' + SKY + '" stroke-width="3"><path d="M30 56h140M30 84h140M30 112h140M30 140h140M30 168h140"/></g><path d="M50 10v200" stroke="' + RED + '" stroke-width="3" opacity=".7"/><g fill="' + INK + '" opacity=".18"><circle cx="30" cy="40" r="5"/><circle cx="30" cy="100" r="5"/><circle cx="30" cy="160" r="5"/></g>'],
  ['note-torn-paper', 220, 160, 'notes', 'torn paper ripped note scrap edge rough', CREAM,
    '<path fill="#000" opacity=".1" d="M20 22l60 6 50-8 70 10 6 120-60 6-50-10-70 8z"/><path fill="' + CREAM + '" d="M12 14l24 6 28-8 30 8 28-8 30 8 28-6 20 6v116l-20 6-28-8-30 8-28-8-30 8-28-6-24 6z"/>'],
  ['note-index-card', 220, 150, 'notes', 'index card note recipe flash card paper lined', WHT,
    '<rect x="10" y="12" width="200" height="128" rx="6" fill="' + WHT + '" stroke="' + INK + '" stroke-opacity=".25" stroke-width="3"/><path d="M10 44h200" stroke="' + RED + '" stroke-width="3" opacity=".8"/><g stroke="' + SKY + '" stroke-width="3"><path d="M24 70h172M24 94h172M24 118h172"/></g>'],
  ['note-push-pin', 120, 200, 'notes', 'push pin thumbtack pinned board note map', RED,
    '<path fill="' + RED + '" d="M40 16h40l-6 58c22 8 34 20 34 34H12c0-14 12-26 34-34z"/><rect x="56" y="108" width="8" height="84" rx="4" fill="' + GRY() + '"/><path d="M48 24h12l-2 40" stroke="' + WHT + '" stroke-width="6" stroke-linecap="round" opacity=".4" fill="none"/>'],

  /* ---- labels ---- */
  ['label-hello-name', 240, 170, 'labels', 'hello my name is label name tag badge conference intro', RED,
    '<rect x="6" y="8" width="228" height="154" rx="12" fill="' + WHT + '" stroke="' + RED + '" stroke-width="6"/><path fill="' + RED + '" d="M6 20a12 12 0 0 1 12-12h204a12 12 0 0 1 12 12v52H6z"/>' + T(120, 38, 22, WHT, 'HELLO') + '<text x="120" y="62" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="' + WHT + '">my name is</text>' + '<path d="M30 130h180" stroke="' + INK + '" stroke-width="3" opacity=".4"/>'],
  ['label-price-round', 200, 200, 'labels', 'price tag round label sale circle shop', GRN,
    '<circle cx="100" cy="100" r="90" fill="' + GRN + '"/><circle cx="100" cy="100" r="78" fill="none" stroke="' + WHT + '" stroke-width="3" stroke-dasharray="3 8" stroke-linecap="round"/>' + T(100, 112, 52, WHT, '$00')],
  ['label-ribbon-banner', 260, 100, 'labels', 'ribbon banner label title heading name plaque', BLUE,
    '<path fill="#000" opacity=".2" d="M10 34h40v40H10l14-20zM250 34h-40v40h40l-14-20z"/><path fill="' + BLUE + '" d="M34 16h192v56H34z"/><path fill="#000" opacity=".25" d="M34 72l16 14V72zM226 72l-16 14V72z"/>'],
  ['label-tag-hanging', 140, 220, 'labels', 'hang tag gift tag price label string shop', ORG,
    '<path fill="' + ORG + '" d="M70 36l50 24v146H20V60z"/><circle cx="70" cy="64" r="10" fill="' + WHT + '"/><path' + ln(INK, 4) + ' d="M70 64C40 30 80 6 100 24"/><rect x="36" y="104" width="68" height="8" rx="4" fill="' + WHT + '" opacity=".8"/><rect x="36" y="128" width="48" height="8" rx="4" fill="' + WHT + '" opacity=".6"/>'],

  /* ---- checks and marks ---- */
  ['mark-check-circle', 200, 200, 'marks', 'check tick done approved success circle correct yes', GRN,
    '<circle cx="100" cy="100" r="90" fill="' + GRN + '"/><path' + ln(WHT, 18) + ' d="M56 104l32 32 58-70"/>'],
  ['mark-check-hand', 180, 150, 'marks', 'check tick hand drawn done correct brush marker', GRN,
    '<path' + ln(GRN, 16) + ' d="M18 80c26 18 40 38 52 56C90 92 124 44 164 16"/>'],
  ['mark-cross-circle', 200, 200, 'marks', 'cross wrong no error cancel fail circle x', RED,
    '<circle cx="100" cy="100" r="90" fill="' + RED + '"/><path' + ln(WHT, 18) + ' d="M66 66l68 68M134 66l-68 68"/>'],
  ['mark-tick-box', 180, 180, 'marks', 'tick box checkbox checklist task done todo', BLUE,
    '<rect x="14" y="14" width="152" height="152" rx="26" fill="' + BLUE + '"/><path' + ln(WHT, 16) + ' d="M48 94l30 30 56-64"/>'],
  ['mark-warning-triangle', 200, 180, 'marks', 'warning caution alert triangle danger attention', YEL,
    '<path fill="' + YEL + '" stroke="' + YEL + '" stroke-width="16" stroke-linejoin="round" d="M100 20L18 158h164z"/><path' + ln(INK, 14) + ' d="M100 66v50"/><circle cx="100" cy="138" r="8" fill="' + INK + '"/>']
];

function GRY() { return '#8C95A6'; }

/* categories shown as chips; existing stickers are mapped here */
const CATEGORIES = [
  ['badges', 'Sale & badges'], ['bubbles', 'Speech & comic'], ['doodles', 'Doodles & arrows'], ['sparkles', 'Stars & sparkles'],
  ['hearts', 'Hearts'], ['faces', 'Faces'], ['weather', 'Weather'], ['food', 'Food'], ['celebrate', 'Celebrate'],
  ['social', 'Social'], ['tape', 'Tape'], ['notes', 'Paper notes'], ['labels', 'Labels'], ['marks', 'Checks & marks'],
  ['frames', 'Frames & shapes'], ['stamps', 'Stamps']
];
const EXISTING = {
  'sale-ribbon': 'badges', 'corner-ribbon': 'badges', starburst: 'badges', 'badge-new': 'badges', 'check-seal': 'marks', seal: 'badges', medal: 'badges', crown: 'badges',
  'stamp-approved': 'stamps', 'stamp-draft': 'stamps', 'stamp-confidential': 'stamps', 'stamp-paid': 'stamps',
  'speech-round': 'bubbles', 'speech-square': 'bubbles', 'speech-thought': 'bubbles',
  'tape-strip': 'tape', 'tape-diagonal': 'tape', washi: 'tape',
  sparkles: 'sparkles', sparkle: 'sparkles', star: 'sparkles', confetti: 'celebrate', 'burst-rays': 'sparkles',
  'arrow-scribble': 'doodles', 'arrow-curved-hand': 'doodles', 'underline-scribble': 'doodles', 'circle-scribble': 'doodles', swoosh: 'doodles', highlighter: 'doodles', flourish: 'doodles',
  heart: 'hearts', 'heart-outline': 'hearts',
  'price-tag': 'labels', 'label-pill': 'labels', 'banner-flag': 'labels', bookmark: 'labels',
  frame: 'frames', 'frame-corners': 'frames', blob: 'frames', 'blob-rose': 'frames', wave: 'frames', 'wave-double': 'frames'
};

function addToken(search, token, name) {
  const t = String(token || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (t.length < 2 && t !== 'x') return;
  if (!search[t]) search[t] = [];
  if (search[t].indexOf(name) < 0) search[t].push(name);
}
function check(id, body) {
  if (/<script|foreignObject|\son[a-z]+\s*=|javascript:|<image|href=/i.test(body)) throw new Error('unsafe sticker ' + id);
  if (body.length > 3000) throw new Error('sticker ' + id + ' is ' + body.length + ' bytes (limit 3000)');
}

/* data = parsed stickers.json; returns it with the new stickers, categories, tags and search index. */
function merge(data) {
  const icons = data.icons;
  ITEMS.forEach(function (it) {
    check(it[0], it[6]);
    icons[it[0]] = { body: it[6], width: it[1], height: it[2], tags: it[4], category: it[3], main: it[5] };
  });
  Object.keys(EXISTING).forEach(function (id) { if (icons[id]) icons[id].category = EXISTING[id]; });
  Object.keys(icons).forEach(function (id) { if (!icons[id].category) icons[id].category = 'frames'; });
  const search = {};
  Object.keys(icons).forEach(function (id) {
    id.split('-').forEach(function (p) { addToken(search, p, id); });
    String(icons[id].tags || '').split(/[^a-z0-9]+/i).forEach(function (p) { addToken(search, p, id); });
    addToken(search, icons[id].category, id);
  });
  data.search = search;
  data.categories = CATEGORIES.filter(function (c) { return Object.keys(icons).some(function (id) { return icons[id].category === c[0]; }); });
  return data;
}

module.exports = { merge: merge, ITEMS: ITEMS, CATEGORIES: CATEGORIES };

if (require.main === module) {
  const data = merge(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  fs.writeFileSync(FILE, JSON.stringify(data));
  const n = Object.keys(data.icons).length;
  const src = fs.readFileSync(JS_PATH, 'utf8');
  fs.writeFileSync(JS_PATH, src.replace(/("stickers":)\d+/, '$1' + n));
  console.log('stickers', n, 'icons', (fs.statSync(FILE).size / 1024).toFixed(0) + 'KB', 'new', ITEMS.length);
}
