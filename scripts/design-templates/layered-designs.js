/* The layered designs collection for the photo and design editor. */
'use strict';

const L = require('./lib');
const A = require('./_layered-art');

const cream = '#FFF3DB', paper = '#F4E9D3', green = '#173E36', fir = '#2D5040';
const ink = '#271F20', red = '#A92E2C', wine = '#681F29', brass = '#DCAD64';
const serif = 'Bodoni Moda', display = 'Instrument Serif', script = 'Pinyon Script', mono = 'Courier Prime';

function add(id, name, bg, style, cats, tags, compose, size = 'invite') {
  L.add({ id: 'layered-' + id, name, size, cats: ['layered-designs', ...cats], style, tags: ['layered', ...tags], ownPhotos: true,
    build(w, h) {
      const k = w / 600, H = h / k, layers = [];
      const shadow = { color: '#24170D55', x: 3 * k, y: 7 * k, blur: 13 * k };
      const text = (id, name, content, x, y, w, s, o = {}) => layers.push(L.T(id, content, k * x, k * y, k * w,
        { f: display, c: ink, lh: 1.08, ...o, s: s * k, name }));
      const center = (id, name, content, y, s, o) => text(id, name, content, 34, y, 532, s, { al: 'center', ...o });
      const label = (id, name, content, y, c = ink) => center(id, name, content, y, 15, { f: 'Inter', wt: 600, ls: .17, c });
      const box = (id, name, x, y, w, h, fill, o = {}) => layers.push(L.R(id, x * k, y * k, w * k, h * k, fill, { name, ...o }));
      const art = (id, name, svg, x, y, w, h, rot = 0, opacity = 1) => layers.push({ id, name, type: 'svg', svg,
        x: x * k, y: y * k, w: w * k, h: h * k, rotation: rot, opacity });
      const photo = (id, name, ref, x, y, w, h, o = {}) => layers.push(L.IMG(id, L.S(ref), x * k, y * k, w * k, h * k, { name, ...o }));
      const icon = (id, name, icon, color, x, y, s, rot = 0) => art(id, name, A.icon(icon, color), x, y, s, s, rot);
      const star = (id, x, y, s, rot = 0, color = brass) => art(id, 'Foil star', A.star(color), x, y, s, s, rot);
      const grain = (color, opacity = .25, kind) => art('texture', kind === 'knit' ? 'Knit texture' : 'Paper grain', A.grain(color, kind), 0, 0, 600, H, 0, opacity);
      const frame = (id, ref, x, y, w, h, rot = 0) => {
        box(id + '-frame', 'Instant print paper', x, y, w, h, cream, { rot, shadow });
        // Rotate the photo centre around the frame centre to keep the margins even.
        const offset = -h * .055, a = rot * Math.PI / 180;
        photo(id + '-photo', 'Replaceable instant photo', ref, x + w * .075 - Math.sin(a) * offset,
          y + h * (.5 - .37) + Math.cos(a) * offset, w * .85, h * .74, { rot });
      };
      compose({ H, k, shadow, text, center, label, box, art, photo, icon, star, grain, frame });
      return { bg, layers };
    }
  });
}

add('night-botanica', 'Night Botanica', '#141415', 'organic', ['event'], ['botanical', 'floral', 'garden', 'exhibition'],
  ({ text, center, label, art, grain }) => {
    grain('#726B60', .54);
    label('date', 'Exhibition dates', 'THE GLASSHOUSE  /  14–22 JUNE', 45, '#E7CEAA');
    art('vine-one', 'Wild olive stem', A.sprig('#344B36', '#718256'), 85, 180, 332, 395, -34);
    art('vine-two', 'Reaching foliage', A.sprig('#445B40', '#91A268'), 225, 218, 300, 365, 38);
    art('iris', 'Indigo iris', A.flower('#8D83CA', '#4B407A', '#FFC66D', 5, 'pointed'), 102, 82, 120, 167, -20);
    art('poppy', 'Vermilion poppy', A.flower('#D9695F', '#9E463F', '#FFC477', 6), 353, 97, 110, 148, 24);
    center('headline-top', 'Headline · first word', 'NIGHT', 130, 176, { f: serif, it: true, c: '#FFF9EB', ls: -.095 });
    text('headline-amp', 'Calligraphic ampersand', '&', 188, 236, 220, 167, { f: script, al: 'center', c: '#E7C98E' });
    art('dahlia', 'Apricot dahlia', A.flower('#F1A076', '#B76546', '#ECCC79', 10), 297, 232, 157, 175, 14);
    art('ranunculus', 'Rose ranunculus', A.flower('#CF627F', '#883E54', '#FBCB7D', 9), 92, 302, 139, 166, -21);
    center('headline-bottom', 'Headline · second word', 'BLOOM', 392, 161, { f: display, it: true, c: cream, ls: -.04 });
    art('orchid', 'Pale orchid', A.flower('#E9C4D7', '#B14C7B', '#FADE9A', 6), 426, 432, 113, 140, 43);
    art('blue-flower', 'Blue flax', A.flower('#7CB8CF', '#4E77AE', cream, 5), 186, 467, 120, 139, -27);
    art('moth-gold', 'Golden silk moth', A.moth('#C49050', '#493108'), 460, 247, 56, 56, -26);
    art('moth-blue', 'Blue silk moth', A.moth('#75ABB2', '#1F4644'), 57, 268, 57, 57, 25);
    center('subtitle', 'Exhibition description', 'A garden after closing time', 627, 42, { it: true, c: cream });
    art('footer-sprig', 'Pressed stem', A.sprig('#75926F', '#A8B37D'), 251, 678, 98, 82, 66);
    label('location', 'Venue', '47 LARK LANE  /  FALLOW & FERN', 782, '#E7CEAA');
  });

add('evergreen-postcard', 'Evergreen Postcard', '#383021', 'retro', ['christmas'], ['scrapbook', 'tree', 'greeting', 'collage'],
  ({ H, k, text, box, art, photo, icon, star, grain }) => {
    photo('hearth', 'Fireplace photo', 'seasonal-holiday-105', 0, 0, 600, H);
    box('warm-shade', 'Warm photo wash', 0, 0, 600, H, '#3F231C', { op: .34 });
    art('ticking', 'Green striped scrap', A.tape('stripe', '#E9E1C7', '#578263'), 7, 255, 178, 311, -7);
    art('receipt', 'Torn receipt', A.paper('#FAEBD5', '#C9B99D'), 435, 204, 155, 285, 6);
    art('barcode', 'Receipt barcode', A.svg(A.series(27, i => A.rect(10 + i * 3, 20, i % 3 ? 1 : 2, 58, '#756050'))), 458, 379, 120, 35, 5);
    art('letter-paper', 'Lined holiday note', A.paper('#FFF0D2', '#D9BDA5'), 77, 71, 409, 192, -8);
    text('greeting', 'Holiday greeting', 'Warmest\nChristmas wishes', 115, 101, 328, 31, { f: mono, wt: 700, al: 'center', rot: -8 });
    icon('paperclip', 'Withicons paperclip', 'paperclip', '#745D45', 86, 44, 75, -16);
    const tree = 'seasonal-evergreen-cutout';
    const size = L.SIZE(tree), scale = Math.min(402 / size.w, 520 / size.h);
    photo('tree', 'Photographic fir sticker', tree, 325 - size.w * scale / 2, 231, size.w * scale, size.h * scale, { rot: 4, shadow: { color: '#21180D80', x: 5 * k, y: 9 * k, blur: 13 * k } });
    box('ticket-paper', 'Admission ticket', 44, 701, 101, 105, '#9AA66B', { rot: -16, stroke: { color: fir, width: 3 * k } });
    text('ticket-words', 'Ticket text', 'ADMIT\nONE', 56, 721, 79, 22, { rot: -16, f: mono, wt: 700, al: 'center', c: '#294338' });
    [ [480,572,46], [527,540,35], [532,614,44], [499,663,32], [543,696,28] ].forEach(([x,y,s], i) => star('star-' + i, x,y,s, i * 13));
    grain('#FCDFC1', .47);
  });

add('redbird-market', 'Redbird Winter Market', '#FBF1DD', 'serif', ['christmas', 'event'], ['folk art', 'linocut', 'winter market'],
  ({ center, label, art, grain }) => {
    const r = '#B52920', p = '#FBF1DD';
    grain('#9D674C', .27);
    label('venue', 'Market location', 'RED BIRD  /  MARKET SQUARE', 45, ink);
    art('star-flower', 'Eight-point carved star', A.folkRosette(r, p, true), 71, 102, 125, 127, -12);
    art('branch-top', 'Carved canopy of leaves', A.folkBough(r, p), 178, 91, 219, 96, 7);
    art('moon', 'Speckled crescent moon', A.folkMoon(r, p), 396, 100, 112, 119, -11);
    art('moon-star', 'Carved star beside the moon', A.star(r, 21), 504, 146, 38, 8);
    art('moon-star-small', 'Small carved star beside the moon', A.star(r, 20), 510, 103, 25, -13);
    art('left-vine', 'Upper left berry bough', A.folkBough(r, p, true), 62, 205, 107, 145, -11);
    art('right-vine', 'Upper right berry bough', A.folkBough(r, p), 437, 205, 103, 140, 9);
    art('left-bird', 'Carved waxwing facing right', A.bird(r, p), 157, 169, 139, 121, -8);
    art('right-bird', 'Carved waxwing facing left', A.bird(r, p, true), 315, 191, 141, 119, 10);
    art('fir-print', 'Linocut fir with carved garlands', A.folkTree(r, p), 218, 270, 164, 181);
    art('left-bloom', 'Scalloped winter rosette', A.folkRosette(r, p), 72, 316, 122, 119, 8);
    art('right-flake', 'Six-armed linocut snowflake', A.folkSnow(r), 406, 316, 117, 115, -9);
    art('left-inner-leaves', 'Inner left feathered sprig', A.folkBough(r, p), 173, 298, 63, 102, 33);
    art('right-inner-leaves', 'Inner right feathered sprig', A.folkBough(r, p, true), 372, 300, 64, 98, -27);
    art('bottom-left', 'Lower left leaf border', A.folkBough(r, p, true), 63, 414, 113, 144, -6);
    art('bottom-right', 'Lower right leaf border', A.folkBough(r, p), 430, 418, 106, 145, 13);
    art('ribbon-left', 'Carved ribbon, left', A.folkRibbon(r, p), 114, 451, 151, 115, 8);
    art('ribbon-right', 'Carved ribbon, right', A.folkRibbon(r, p, true), 335, 451, 150, 115, -8);
    art('ornament', 'Carved teardrop ornament', A.folkBauble(r, p), 254, 471, 92, 115);
    [[303,164,21], [194,283,18], [391,275,19], [193,423,22], [389,424,24], [287,444,26], [107,553,16], [480,549,16]].forEach(([x,y,s], i) =>
      art('carved-star-' + i, 'Carved accent star', A.star(r, 19), x, y, s, i * 9));
    center('title', 'Market headline', 'WINTER MARKET', 606, 75, { f: serif, ls: -.064 });
    center('schedule', 'Market dates', '07–15 December', 704, 37, { it: true, c: r });
    label('footer', 'Market offerings', 'PAPER GOODS   ·   CIDER   ·   LIVE MUSIC', 778);
  });

add('december-film', 'December on Film', '#102D27', 'retro', ['christmas', 'personal'], ['filmstrip', 'photos', 'scrapbook', 'family card', 'baking', 'champagne toast', 'puppy'],
  ({ H, label, text, box, art, photo, icon, star, grain, frame, shadow }) => {
    photo('greenery', 'Evergreen background photo', 'seasonal-holiday-103', 0, 0, 600, H);
    box('shade', 'Deep green shade', 0, 0, 600, H, green, { op: .57 });
    box('film-base', 'Film strip', 29, 119, 543, 139, '#1E211D', { rot: -4, shadow });
    const holes = A.series(22, i => A.rect(2 + i * 4.5, 1, 2.3, 3.4, '#ECDAB4') + A.rect(2 + i * 4.5, 95, 2.3, 3.4, '#ECDAB4'));
    art('perforation', 'Film perforations', A.svg(holes), 30, 113, 540, 148, -4);
    ['kids-family-001','wedding-215','seasonal-holiday-104','seasonal-holiday-106'].forEach((ref, i) =>
      photo('film-' + i, 'Replaceable film photograph ' + (i + 1), ref, 45 + i * 132, 150 - i * 9, 117, 95, { rot: -4 }));
    art('letter', 'Lined letter paper', A.paper(cream, '#D4B9A7'), 171, 268, 335, 354, 7);
    icon('clip', 'Withicons paperclip', 'paperclip', '#836448', 192, 240, 68, -19);
    text('greeting', 'Letter heading', 'Christmas, with love', 201, 315, 280, 29, { f: mono, wt: 700, al: 'center', rot: 7 });
    text('message', 'Handwritten letter', 'For the nights we lingered,\nfor the people who stayed,\nfor every little light\nalong the way.', 204, 378, 268, 35, { f: script, al: 'center', rot: 7, lh: 1.18 });
    frame('instant', 'pets-007', 40, 501, 195, 214, -10);
    art('bottom-evergreen', 'Pine sprig', A.sprig('#415840', '#89A16A', '#B24838'), 358, 552, 207, 188, 22);
    art('ornament', 'Golden glass ornament', A.bauble('#AC7A38', '#FDE5A4'), 408, 16, 131, 126, 9);
    [[38,62,54], [95,41,29], [469,571,39], [511,635,47], [460,671,30], [65,744,42]].forEach(([x,y,s], i) => star('star-' + i,x,y,s,i*19));
    label('footer', 'Family signature', 'THE WINTER POST  /  VOL. 12', 782, cream);
    grain('#F1D2A1', .33);
  });

add('ribbon-and-rouge', 'Ribbon & Rouge', '#791D28', 'editorial', ['christmas', 'personal'], ['photo greeting', 'ribbon', 'wreath', 'collage', 'couple', 'kitten'],
  ({ H, text, label, art, grain, frame, icon, star, box }) => {
    box('wine-border', 'Burgundy border', 14, 14, 572, H - 28, null, { stroke: { width: 2, color: '#DBAC7D' } });
    text('background-script', 'Decorative script', 'Gather\n    & Glow\nLove, always', -8, 170, 620, 121, { f: script, c: '#FDE8C6', rot: -16, op: .78, lh: 1.14 });
    art('sprig-one', 'First wreath branch', A.sprig('#28483B', '#9A9C68', '#CB4643'), 76, -50, 275, 225, 102);
    art('sprig-two', 'Second wreath branch', A.sprig('#395040', '#9AA66D', '#DB4242'), 282, -42, 245, 208, 139);
    art('bow', 'Crimson velvet bow', A.bow('#B9333B', '#721D29', '#F4867C'), 171, 19, 257, 162, -2);
    frame('portrait', 'wedding-201', 308, 225, 231, 285, 6);
    frame('pet', 'pets-011', 60, 417, 244, 269, -11);
    art('tag', 'Die-cut gift tag', A.svg(A.path('M5 18L26 2H74L95 18V100H5Z', cream) + A.dot(50, 13, 4.5, wine)), 225, 295, 136, 209, 8);
    icon('printed-flake', 'Withicons snowflake print', 'snowflake', red, 252, 351, 83, 8);
    text('tag-copy', 'Printed message on tag', 'TO OUR\nFAVORITES', 238, 436, 119, 15, { f: mono, wt: 700, al: 'center', c: red, rot: 8 });
    star('foil-one', 513, 587, 44, 15);
    star('foil-two', 458, 625, 29, 26);
    label('footer', 'Holiday sign-off', 'LOVE FROM  /  THE LARKINS', 781, cream);
    grain('#FFCBAD', .43);
  });

add('season-of-giving', 'Season of Giving', '#EEDBC3', 'luxury', ['christmas', 'sale'], ['gift', 'advertisement', 'ornaments', 'boutique'],
  ({ H, text, box, art, photo, star, grain, label, shadow }) => {
    photo('table', 'Gift-wrap background photo', 'seasonal-holiday-003', 0, 0, 600, H);
    box('paper-mat', 'Cream wrapping paper', 51, 51, 498, 738, '#F7E9CE', { rot: -5, shadow, op: .97 });
    art('gold-bauble', 'Gold ornament', A.bauble('#B98D56','#FFF0BD'), 419, 59, 128, 128, -14);
    art('ruby-bauble', 'Painted red ornament', A.bauble('#A82B39','#E9AC73', true), 336, 22, 112, 112, 11);
    art('gift', 'Wrapped gift box', A.svg(A.rect(3, 7, 94, 87, '#862635') + A.rect(6, 10, 87, 79, '#A63C4A') + A.rect(10,14,79,71,'#B9545D') + A.rect(43,8,14,84,'#732537') + A.rect(5,39,89,14,'#732537') + A.line('M9 11H92V88', '#DA8385', 1)), -4, 195, 319, 315, 17);
    art('ribbon', 'Gift box ribbon', A.bow('#A83445', '#6A1F2C', '#F38F99'), 18, 224, 259, 219, 15);
    text('brand', 'Shop name', 'VELVET\n& VINE', 336, 194, 178, 26, { f: serif, ls: .10, al: 'center' });
    text('offer', 'Seasonal offer', 'Thoughtful gifts\nfrom small makers.', 315, 287, 208, 25, { it: true, al: 'center' });
    art('gift-tag', 'Scalloped cream gift tag', A.svg(A.path('M25 5Q50-4 75 5Q93 11 95 25L94 82Q94 97 77 99H23Q6 96 6 82L5 25Q6 11 25 5Z', cream) + A.dot(50, 10, 3, '#945634')), 274, 424, 283, 306, -13);
    text('tag-headline', 'Calligraphic campaign title', 'Season\nof Giving', 293, 467, 252, 63, { f: script, c: wine, al: 'center', rot: -13, lh: 1 });
    text('details', 'Shop details', 'THE GIFT EDIT\n06–24 DECEMBER\n11 BRAMBLE ROW', 66, 614, 181, 19, { f: mono, wt: 700, lh: 1.42 });
    star('small-star', 448, 699, 42, 18);
    label('footer', 'Campaign sign-off', 'WRAPPED AND READY TO GIVE', 767, '#533B37');
    grain('#B97557', .23);
  });

add('love-peace-joy', 'Love, Peace & Joy', '#1C3930', 'retro', ['christmas', 'personal'], ['plaid', 'notebook', 'photo card', 'couple'],
  ({ H, text, label, art, box, grain, frame, shadow }) => {
    art('plaid', 'Tartan wrapping paper', A.tape('plaid', '#173C32', '#912E3B'), 0, 0, 600, H);
    box('portrait-mat', 'Offset paper mount', 80, 224, 454, 541, '#C1A88C', { rot: -3, shadow });
    frame('couple', 'wedding-216', 92, 248, 431, 475, -3);
    art('tape-left', 'Peppermint tape, left', A.tape('stripe', cream, '#CA5B46'), 43, 312, 117, 38, -31);
    art('tape-right', 'Peppermint tape, right', A.tape('stripe', cream, '#CA5B46'), 452, 217, 128, 41, 34);
    art('notebook', 'Notebook page', A.paper('#FCEDD0', '#C4A9A5', true), 38, 62, 300, 245, -7);
    text('written', 'Three handwritten wishes', 'love\npeace\njoy', 102, 80, 189, 56, { f: script, rot: -7, lh: .94 });
    art('medallion', 'Pressed brass medallion', A.seal(), 418, 110, 124, 124, 10);
    label('footer', 'Family sign-off', 'WITH LOVE,  /  THE OAKLEYS', 785, cream);
    grain('#E6C698', .37);
  });

add('holly-and-gold', 'Holly & Gold', '#842B32', 'luxury', ['christmas'], ['doily', 'tartan', 'gold ornament', 'greeting card'],
  ({ H, center, label, art, star, grain }) => {
    art('upper-ribbon', 'Tartan ribbon, top', A.tape('plaid'), -4, 48, 612, 55, -7);
    art('lower-ribbon', 'Tartan ribbon, bottom', A.tape('plaid'), -4, 724, 612, 56, 7);
    art('top-tape', 'Striped tape, top', A.tape('stripe', cream, '#C7624C'), -6, 110, 144, 33, 10);
    art('bottom-tape', 'Striped tape, bottom', A.tape('stripe', cream, '#C7624C'), 454, 733, 144, 34, -12);
    art('lace', 'Cut-paper doily', A.doily('#A65752', '#681F29'), 40, 162, 520, 536, -5);
    art('seal', 'Pressed gold tree seal', A.seal(), 48, 31, 135, 135, -10);
    art('ornament-top', 'Glittering gold ornament', A.bauble('#AC7847', '#FFE7AD'), 458, 140, 112, 124, 13);
    art('ornament-bottom', 'Painted ruby ornament', A.bauble('#A13A44', '#EAC580', true), 24, 594, 133, 132, -14);
    center('first-line', 'Holiday greeting, first line', 'MERRY', 283, 147, { f: serif, c: cream, ls: -.02 });
    center('second-line', 'Holiday greeting, second line', 'CHRISTMAS', 439, 83, { f: serif, c: cream, ls: -.06 });
    [[106,284,-64], [216,304,-23], [313,325,9], [453,283,34], [77,450,-91], [260,453,-56], [464,461,21]].forEach(([x,y,rot], i) =>
      art('sprig-' + i, 'Holly sprig', A.sprig('#2A573D','#A8A65A','#D94B36'), x,y,57,48,rot));
    [[189,26,42], [226,61,32], [17,173,36], [469,641,41], [519,666,34], [429,690,34], [541,707,37]].forEach(([x,y,s], i) => star('star-' + i,x,y,s,i*19));
    label('footer', 'Greeting sign-off', 'FROM OUR HOME TO YOURS', H - 38, cream);
    grain('#F2BE97', .38);
  });

const pixelTree = '....x..../...xxx.../..xxxxx../...xxx.../..xxxxx../.xxxxxxx./..xxxxx../.xxxxxxx./xxxxxxxxx/....x....';
const santa = '...xxxxx../..xxxxxxx./.xxxxxxxxx/211111111./.21.1.12../.2.222.2../.2222222../..22222.../...222....';
const deer = 'x.x.....x.x/x.x.....x.x/.xxx...xxx./...xxxxx.../....xxx..../....xxx..../..xxxxxxx../.xxxxxxxxx./xxxxxxxxxx./x.xxx.x.xx./..x.x.x..x.';
const stitches = 'x...x...x...x...x...x...x...x...x...x...x...x...x...x...x/.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x./..x...x...x...x...x...x...x...x...x...x...x...x...x...x..';

add('secret-santa-stitch', 'Secret Santa Stitch', '#F0E1C9', 'playful', ['christmas', 'party', 'invitations'], ['knit', 'pixel', 'cross stitch', 'secret santa'],
  ({ k, H, center, art, icon, box, grain }) => {
    const berry = '#AC312F', pine = '#3C6E4E';
    grain('#987554', .46, 'knit');
    box('border', 'Stitched card border', 12, 12, 576, H - 24, null, { stroke: { color: '#9B4C43', width: 1.1 * k } });
    center('date', 'Party date and time', 'DEC 22  /  4 PM', 39, 23, { f: 'Pixelify Sans', c: berry, ls: .10 });
    [55,102,445,492].forEach((x, i) => art('tree-' + i, 'Cross-stitch evergreen', A.knit(pixelTree, pine), x, 86, 53, 73));
    art('santa', 'Cross-stitch Santa', A.knit(santa, berry, '#854538'), 250, 70, 100, 100);
    [28,70,491,533].forEach((x, i) => icon('flake-' + i, 'Withicons snowflake', 'snowflake', berry, x, 185, 27));
    center('title', 'Secret Santa headline', 'Secret\nSanta', 161, 108, { f: 'Pixelify Sans', wt: 500, c: berry, lh: .77, ls: -.075 });
    center('caption', 'Invitation message', 'A little mystery under the tree', 363, 31, { f: display, c: berry, it: true });
    art('reindeer-left', 'Cross-stitch reindeer, left', A.knit(deer, berry), 34, 439, 99, 100, -3);
    art('reindeer-right', 'Cross-stitch reindeer, right', A.knit(deer, berry), 467, 439, 99, 100, 3);
    art('stitched-line', 'Cross-stitch zigzag', A.knit(stitches, berry), 137, 445, 326, 42);
    center('footer', 'Invitation details', 'The Cedar Room  ·  Gifts up to $20', 493, 23, { f: mono, wt: 700, c: pine });
    art('stitched-baseline', 'Cross-stitch bottom border', A.knit(stitches, berry), 71, 558, 458, 32);
  }, 'ig-post');

add('civic-arches', 'Festival of Arches', '#F0DDBA', 'editorial', ['event', 'travel'], ['civic poster', 'architecture', 'engraving', 'festival'],
  ({ H, text, box, art, grain, icon }) => {
    const blue = '#284975', fire = '#D84733', deep = '#263343';
    box('cobalt', 'Cobalt colour field', 0, 0, 600, 242, blue);
    art('orange', 'Vermilion colour field', A.svg(A.path('M97 0H100V100H0V60Q40 22 97 0Z', fire)), 288, 452, 312, H - 452);
    art('engravings', 'Civic gate engraving', A.engraving(), 3, 150, 569, 509, -4);
    text('title', 'Festival headline', 'FESTIVAL\nOF ARCHES', 28, 37, 440, 72, { c: cream, ls: -.045, lh: .91, f: serif });
    text('date', 'Festival date', '14/07', 453, 67, 119, 49, { c: cream, al: 'right' });
    text('description', 'Festival description', 'An evening of music, light and city stories.', 28, 672, 354, 24, { f: display, c: blue, it: true });
    box('location-block', 'Location label background', 0, 720, 228, 71, blue);
    text('location', 'Festival location', 'OLD GATE SQUARE\nSUNSET TO MIDNIGHT', 20, 730, 199, 15, { f: mono, c: cream, wt: 700, lh: 1.35 });
    icon('music', 'Withicons music note', 'music-note', cream, 429, 741, 33);
    icon('marker', 'Withicons map pin', 'map-pin', cream, 488, 741, 33);
    text('credit', 'Organiser', 'THE OPEN CITY SOCIETY', 308, 795, 268, 15, { f: 'Inter', c: deep, al: 'right', wt: 700, ls: .12 });
    grain('#624A33', .24);
  });

add('wild-verge', 'Wild Verge Fragrance', '#384C36', 'minimal', ['beauty', 'launch'], ['fragrance', 'meadow', 'spring', 'beauty campaign'],
  ({ H, text, box, art, photo }) => {
    photo('meadow', 'Replaceable meadow artwork', 'nature-meadow-editorial', 0, 0, 600, H);
    box('top-shade', 'Top colour wash', 0, 0, 600, 291, L.lin(['#18281BD6', '#18281B00'], 90));
    box('bottom-shade', 'Bottom colour wash', 0, 515, 600, H - 515, L.lin(['#1F2D1A00', '#172311E6'], 90));
    text('collection', 'Fragrance house', 'FALLOW & FERN', 32, 35, 410, 17, { f: 'Inter', c: cream, wt: 600, ls: .19 });
    text('season', 'Season', 'SPRING IN THE WILD', 32, 74, 538, 45, { f: 'Inter', c: cream, wt: 500, ls: -.05 });
    text('notes', 'Fragrance notes', 'Sweetgrass / Violet leaf / Rain', 34, 134, 416, 20, { f: 'Inter', c: cream, wt: 400 });
    [[61,254,300,340,-31], [386,204,135,144,24], [394,408,123,166,-14]].forEach(([x,y,w,h,rot], i) =>
      art('study-ring-' + i, 'Fine outlined study ring', A.svg('<ellipse cx="50" cy="50" rx="48" ry="48" fill="none" stroke="#FFF6DB" stroke-width=".67"/>'), x,y,w,h,rot,.89));
    text('product', 'Fragrance name', 'WILD\nVERGE', 229, 591, 340, 93, { f: 'Inter', c: cream, wt: 500, al: 'right', lh: .86, ls: -.085 });
    box('underline', 'Fragrance name underline', 307, 768, 259, 1.4, cream);
    text('bottle', 'Bottle specification', 'EAU DE PARFUM  /  50 ML', 276, 783, 288, 13, { f: 'Inter', wt: 600, ls: .14, al: 'right', c: cream });
  });

add('back-to-class', 'Back to Class Party', '#A9BDE4', 'playful', ['education', 'party', 'invitations'], ['school', 'stationery', 'notebook', 'invitation'],
  ({ H, text, center, label, art, box, star, icon, grain }) => {
    const pink = '#EAA5B2', pencil = '#4F4D6E';
    const lace = A.svg(A.series(11, i => A.dot(i * 10, 0, 5.05, cream)), '0 0 100 6');
    art('scallop', 'Scalloped edge, top', lace, 0, 0, 600, 39);
    art('scallop-bottom', 'Scalloped edge, bottom', lace, 0, H - 37, 600, 39, 180);
    art('notebook-page', 'Lined invitation paper', A.paper('#FFF5E8', '#ABB3CE', true), 76, 122, 448, 542, -7);
    art('planner', 'Pink pocket planner', A.svg(A.path('M8 9Q9 4 16 4H94V91H12Q6 89 6 81Z', '#D48B96') + A.path('M7 4H91V84H11Q6 85 7 90Z', '#F2B8C0') + A.rect(69,5,8,79,'#CA8790') + A.line('M14 8H88V78H14', '#FFF0DF', 1)), 11, 100, 154, 192, 25);
    art('ribbon', 'Ivory satin ribbon', A.bow('#F8E7CE', '#C0A992', '#FFF8EC'), 227, 96, 150, 86, -5);
    art('tape', 'Pink striped washi tape', A.tape('stripe', '#E792AD', '#FADADC'), 50, 491, 146, 38, 7);
    icon('clip', 'Withicons paperclip', 'paperclip', pencil, 464, 98, 69, 4);
    text('intro', 'Invitation intro', 'Back to', 157, 221, 275, 38, { f: mono, wt: 700, al: 'center', rot: -7 });
    center('headline', 'Script headline', 'School', 274, 151, { f: script, rot: -7 });
    box('pink-highlight', 'Pink paper highlight', 231, 419, 183, 63, pink, { rot: -7 });
    text('party', 'Party label', 'Party', 247, 424, 161, 40, { f: mono, wt: 700, al: 'center', rot: -7 });
    text('date', 'Date and time', 'FRI 17 OCT\n6–8 PM', 143, 547, 147, 25, { f: mono, wt: 700, rot: -7 });
    text('place', 'Event location', 'THE ASSEMBLY\nHALL', 344, 522, 150, 20, { f: mono, rot: -7 });
    art('pencil', 'Pink desk pencil', A.svg(A.path('M4 40L22 31H95V65H22L4 53Z', '#DB91A0') + A.path('M2 46L21 31 22 65 2 52Z', '#E7C8AD') + A.path('M0 48L8 43V56L0 51Z', pencil) + A.rect(79,31,16,34,'#F5BFC6') + A.line('M24 37H78', '#FCCAD2', 1.4)), 468, 441, 128, 70, 21);
    star('upper-star', 428, 224, 49, 12, '#8584A2');
    star('bottom-star', 83, 600, 63, -10, '#8C88A3');
    star('bottom-pink-star', 130, 615, 51, 8, '#D679A0');
    center('sign-off', 'Invitation sign-off', 'See you in class!', 717, 34, { f: 'Fraunces', wt: 700, c: cream });
    label('footer', 'School name', 'BRIGHTWELL ARTS ACADEMY', 772, '#293869');
    grain('#637BA2', .34);
  });

add('ink-tides', 'Ink Tides Exhibition', '#F2EEE7', 'editorial', ['event'], ['liquid art', 'marbling', 'gallery', 'exhibition'],
  ({ text, box, photo, grain }) => {
    grain('#9A8C84', .43);
    text('location', 'Gallery name', 'AT THE NORTHLIGHT GALLERY', 34, 43, 373, 16, { f: 'Inter', wt: 700, ls: .065 });
    text('edition', 'Exhibition series', 'Contemporary Studies in Colour', 34, 67, 375, 14, { f: 'Inter', it: true });
    text('opening', 'Opening day and hours', 'SAT 11 OCT\n3–9 PM', 425, 38, 142, 14, { f: 'Inter', al: 'right', wt: 600, lh: 1.2 });
    photo('marbling', 'Replaceable ink marbling artwork', 'abstract-ink-tides', 34, 107, 532, 518);
    box('divider', 'Fine caption rule', 34, 649, 532, 1, '#2C2826');
    text('title', 'Exhibition headline', 'INK TIDES', 32, 660, 456, 52, { f: 'Space Grotesk', wt: 700, ls: -.055 });
    text('series', 'Exhibition subtitle', 'ANNUAL EXHIBITION OF FLUID ART', 34, 727, 503, 17, { f: 'Inter', wt: 700 });
    text('caption', 'Exhibition details', 'New work from the Northlight Studio artists.', 34, 768, 350, 14, { f: 'Inter' });
    text('entry', 'Ticket information', 'FREE ENTRY\nDoors open at 3 pm', 401, 765, 164, 14, { f: 'Inter', al: 'right' });
  });
