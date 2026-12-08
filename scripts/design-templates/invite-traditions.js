/* Wedding templates by tradition (the gallery's Wedding category filters by `trad`): two or three per tradition, in the
   same emblems and border patterns as the wedding suite maker (assets/js/makers/weddingsuite.js, drawn here by loading
   that file and the luxe ornament library in a stub window), plus RSVP cards whose QR layer stays editable (Edit QR).
   Names, places and numbers are invented; the phone numbers are in reserved drama ranges. */
'use strict';
const path = require('path');
const { add, R, FRAME, IMG, T: TX } = require('./lib');
const I = require('./_invite');
const { S } = require('./lib');

/* The maker's drawing code is browser code: give it the little it needs. */
const saved = global.window;
global.window = { LE: { makers: { register() {}, date: { format: (d) => d } } } };
require(path.join(__dirname, '../../assets/js/makers/luxe.js'));
require(path.join(__dirname, '../../assets/js/makers/rsvpkit.js'));
require(path.join(__dirname, '../../assets/js/makers/weddingsuite.js'));
const M = global.window.LE.makers;
global.window = saved;
const WS = M.weddings, X = M.luxe, RSVP = M.rsvp;
const RLM = '‏';

function emblem(trId, paint, p2, size) {
  const s = size || 400, A = new X.Art(s, s, () => 0.5);
  WS.motif(A, WS.TRADITIONS[trId].motif, s / 2, s / 2, s * 0.92, paint, p2, s * 0.014);
  return { svg: A.markup(), h: 190 };
}
/* Top and bottom borders of the tradition's pattern, on a band of colour. */
const bands = (trId, ground, p, p2, p3) => (W, H, k) => {
  const bh = 120 * k, A = new X.Art(W, H, () => 0.5);
  if (ground) { A.box(0, 0, W, bh + 30 * k, ground); A.box(0, H - bh - 30 * k, W, bh + 30 * k, ground); }
  WS.band(A, WS.TRADITIONS[trId].band, 0, 15 * k, W, bh, p, p2, p3, 3 * k);
  WS.band(A, WS.TRADITIONS[trId].band, 0, H - bh - 15 * k, W, bh, p, p2, p3, 3 * k);
  return [{ id: 'border', type: 'svg', name: 'Border', svg: A.markup(), x: 0, y: 0, w: W, h: H }];
};
const WC = ['wedding', 'invitations'];
const T = (id, name, trad, size, tags, build, extra) => add(Object.assign({ id, name, size, style: 'luxury', cats: WC.slice(), tags: tags.concat([WS.TRADITIONS[trad].name.toLowerCase()]), brand: '', trad, build }, extra || {}));

/* An RSVP card with a live code: a WhatsApp reply to the host, editable with Edit QR. */
function rsvpCard(trad, p, who, phone) {
  const link = RSVP.wa(phone, RSVP.replyText({ title: who }));
  return (W, H) => {
    const k = W / 1050, L = [], ink = p.ink, acc = p.accent, q = W * 0.46, cx = W / 2;
    if (p.media) {
      L.push(IMG('photo', p.media.ref, 0, 0, W, H, { name: 'Backdrop photo' }));
      L.push(R('veil', 0, 0, W, H, p.media.veil || 'rgba(255,252,246,.55)', { name: 'Shade' }));
    }
    if (p.decor && !p.media) L.push(I.decor(p.decor, W, H, k, Object.assign({ count: 30 }, p)));
    if (p.frame !== 'none') L.push(FRAME('frame', 40 * k, 40 * k, W - 80 * k, H - 80 * k, acc, 3 * k));
    L.push(TX('who', who.toUpperCase(), 90 * k, 150 * k, W - 180 * k, { s: 30 * k, f: 'Montserrat', wt: 600, c: acc, al: 'center', ls: 0.16 }));
    L.push(TX('title', 'Kindly reply', 60 * k, 210 * k, W - 120 * k, { s: 130 * k, f: p.tf || 'Pinyon Script', wt: p.tw || 400, c: ink, al: 'center', lh: 1.1 }));
    L.push(TX('by', 'by the first of May', 60 * k, 380 * k, W - 120 * k, { s: 44 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center' }));
    L.push(R('qr-tile', cx - q / 2 - 22 * k, 500 * k, q + 44 * k, q + 44 * k, '#FFFFFF', { name: 'Code tile' }));
    L.push({ id: 'rsvp-qr', type: 'svg', name: 'RSVP code', x: Math.round(cx - q / 2), y: Math.round(522 * k), w: Math.round(q), qr: { text: link, fg: '#111111', bg: '#FFFFFF' } });
    L.push(TX('caption', 'SCAN TO REPLY ON WHATSAPP', 60 * k, 1050 * k, W - 120 * k, { s: 30 * k, f: 'Montserrat', wt: 700, c: acc, al: 'center', ls: 0.12 }));
    L.push(TX('phone', 'or message ' + phone, 60 * k, 1110 * k, W - 120 * k, { s: 38 * k, f: 'Cormorant Garamond', wt: 500, c: ink, al: 'center' }));
    L.push(TX('note', 'Your reply opens in WhatsApp, already written.', 90 * k, 1260 * k, W - 180 * k, { s: 28 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center' }));
    return { bg: p.bg, layers: L };
  };
}

/* ---------- Christian and Catholic ---------- */
T('wed-trad-christian-gilded', 'Christian invitation, gilded laurel', 'christian', 'invite', ['church', 'laurel', 'gold foil'],
  (W, H) => I.card(W, H, { media: { ref: S('st-roses-ivory'), inset: { t: 0.2, b: 0.2 }, over: { foil: 'deep' } }, bg: '#FAF7F1', ink: '#2E2A25', accent: '#9C8456', frame: 'deco', ornament: emblem('christian', 'gold'), foil: 'gold',
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Eleanor\n& Samuel', ts: 200, sub: 'request the honour of your presence at their marriage', lines: [{ caps: true, t: 'SATURDAY 12 JUNE 2027 · TWO O’CLOCK' }, 'St Mary’s Church, Bath'], foot: 'RECEPTION TO FOLLOW' }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-catholic-mass', 'Catholic Nuptial Mass invitation', 'catholic', 'invite', ['nuptial mass', 'church', 'navy'],
  (W, H) => I.card(W, H, { media: { ref: S('st-lilies-navy'), inset: { t: 0.2, b: 0.2 } }, bg: '#26294F', ink: '#F6F1E7', accent: '#D8BC77', frame: 'double', ornament: emblem('catholic', 'gold'), foil: 'gold', capsFont: 'Cinzel',
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Lucia\n& Mateo', ts: 190, sub: 'request the honour of your presence at the celebration of their marriage', lines: [{ caps: true, t: 'NUPTIAL MASS', c: '#E9D08F' }, { t: 'Saturday 4 September 2027 at one o’clock', c: '#F6F1E7' }, { t: 'Church of the Holy Name, Dublin', c: '#F6F1E7' }] }));
T('wed-trad-christian-rsvp', 'Church wedding RSVP card with code', 'christian', 'rsvp', ['rsvp', 'whatsapp', 'qr'],
  rsvpCard('christian', { media: { ref: S('st-roses-ivory') }, bg: '#FAF7F1', ink: '#2E2A25', accent: '#9C8456', frame: 'single', tf: 'Pinyon Script' }, 'Eleanor & Samuel', '+44 7700 900123'), { style: 'serif' });

/* ---------- Hindu ---------- */
T('wed-trad-hindu-north-heritage', 'Shubh Vivah invitation, marigold toran', 'hindu-north', 'invite', ['shubh vivah', 'toran', 'maroon', 'gold', 'shaadi'],
  (W, H) => I.card(W, H, { media: { ref: S('st-marigold-toran'), inset: { t: 0.23, b: 0.24, l: 0.16, r: 0.16 } }, bg: '#FBE8CC', bgLayer: bands('hindu-north', '#781530', '#E0951C', '#C2185B', '#1F6F5C'), ink: '#4A1424', accent: '#781530', frame: 'none', ornament: emblem('hindu-north', '#781530', '#E0951C'),
    intro: 'WITH THE BLESSINGS OF OUR ELDERS', title: 'Ananya\n& Rohan', tf: 'Yeseva One', ts: 170, sub: 'शुभ विवाह', subF: 'Tiro Devanagari Hindi', subIt: false, lines: [{ caps: true, t: 'MEHNDI · FRIDAY 12 FEBRUARY' }, { caps: true, t: 'SANGEET · SATURDAY 13 FEBRUARY' }, { caps: true, t: 'PHERAS · SUNDAY 14 FEBRUARY · 8 PM' }, 'The Banyan Courtyard, Udaipur'], capsS: 26 }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-mehndi-story', 'Mehndi invitation story', 'hindu-north', 'story', ['mehndi', 'haldi', 'story', 'whatsapp'],
  (W, H) => I.card(W, H, { media: { ref: S('st-marigold-saffron'), inset: { t: 0.16, b: 0.16, l: 0.16, r: 0.16 } }, bg: '#FFF8EC', bgLayer: bands('hindu-north', null, '#E0951C', '#C2185B', '#1F6F5C'), ink: '#4A1424', accent: '#C2185B', frame: 'none', ornament: emblem('hindu-north', '#C2185B', '#E0951C'),
    intro: 'ANANYA & ROHAN', title: 'Mehndi', tf: 'Great Vibes', ts: 300, sub: 'An afternoon of henna, music and colour', subS: 54, lines: [{ caps: true, t: 'FRIDAY 12 FEBRUARY · 4 PM' }, 'The Banyan Courtyard, Udaipur', { caps: true, t: 'COLOURFUL FESTIVE WEAR' }], lineS: 54, capsS: 40, introS: 36 }), { style: 'organic' });
T('wed-trad-hindu-south-temple', 'Tamil wedding invitation, temple border', 'hindu-south', 'invite', ['muhurtham', 'tamil', 'kanjivaram', 'temple'],
  (W, H) => I.card(W, H, { media: { ref: S('st-banana-jasmine'), inset: { t: 0.2, b: 0.18, l: 0.2, r: 0.2 } }, bg: '#FFF9EC', bgLayer: bands('hindu-south', '#0F4A3A', '#E8B021', '#C8102E'), ink: '#3B1E10', accent: '#0F4A3A', frame: 'none', ornament: emblem('hindu-south', '#0F4A3A', '#C8102E'),
    intro: 'WITH THE BLESSINGS OF OUR ELDERS', title: 'Meenakshi\n& Karthik', tf: 'Yeseva One', ts: 160, sub: 'திருமண அழைப்பிதழ்', subF: 'Noto Serif Tamil', subIt: false, lines: [{ caps: true, t: 'MUHURTHAM · 9 TO 10.30 AM' }, 'Thursday 21 January 2027', 'Sri Kalyana Mandapam, Madurai'] }));

/* ---------- Sikh ---------- */
T('wed-trad-sikh-anand-karaj', 'Anand Karaj invitation, phulkari', 'sikh', 'invite', ['anand karaj', 'gurdwara', 'phulkari', 'punjabi'],
  (W, H) => I.card(W, H, { media: { ref: S('st-phulkari'), inset: { t: 0.22, b: 0.22 } }, bg: '#FFF8EE', bgLayer: bands('sikh', '#1C2C5B', '#E9851A', '#D6336C'), ink: '#2B1C3F', accent: '#1C2C5B', frame: 'none', ornament: emblem('sikh', '#E9851A', '#D6336C'),
    intro: 'WITH THE BLESSINGS OF WAHEGURU AND OUR ELDERS', title: 'Simran\n& Arjun', tf: 'Yeseva One', ts: 160, sub: 'ਅਨੰਦ ਕਾਰਜ', subF: 'Noto Serif Gurmukhi', subIt: false, lines: [{ caps: true, t: 'SATURDAY 6 MARCH 2027 · 10 AM' }, 'Gurdwara Sahib, Southall', { caps: true, t: 'PLEASE COVER YOUR HEAD IN THE GURDWARA' }], capsS: 24 }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-sikh-jaggo', 'Jaggo night invitation', 'sikh', 'invite', ['jaggo', 'sangeet', 'punjabi', 'night'],
  (W, H) => I.card(W, H, { media: { ref: S('st-phulkari'), inset: { t: 0.22, b: 0.22 }, over: { ink: '#2B1C3F', accent: '#C2185B' } }, bg: '#1C2C5B', bgLayer: bands('sikh', null, '#E9851A', '#D6336C'), ink: '#FFF8EE', accent: '#F4B860', frame: 'none', ornament: emblem('sikh', '#E9851A', '#D6336C'),
    intro: 'SIMRAN & ARJUN', title: 'Jaggo', tf: 'Great Vibes', ts: 300, sub: 'A night of folk song and dance', lines: [{ caps: true, t: 'FRIDAY 5 MARCH 2027 · 9 PM' }, { t: 'The Grange, Hayes', c: '#FFF8EE' }] }), { style: 'bold' });

/* ---------- Jewish ---------- */
T('wed-trad-jewish-chuppah', 'Jewish wedding invitation, Hebrew and English', 'jewish', 'invite', ['chuppah', 'hebrew', 'bilingual', 'navy'],
  (W, H) => I.card(W, H, { media: { ref: S('st-hydrangea-olive'), inset: { t: 0.25, b: 0.18 } }, bg: '#FAFAF7', bgLayer: bands('jewish', null, '#1E3A68'), ink: '#1E2B45', accent: '#1E3A68', frame: 'none', ornament: emblem('jewish', '#1E3A68', '#A83A3A'),
    intro: RLM + 'קול ששון וקול שמחה' + RLM, capsFont: 'Frank Ruhl Libre', introLs: 0.04, introS: 40, title: 'Miriam\n& Daniel', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 180, sub: 'invite you to share in their joy at their marriage',
    lines: ['Sunday 13 June 2027 · 6 pm', RLM + 'ז׳ בתמוז תשפ״ז' + RLM, 'Kabbalat panim at five', 'The Glasshouse, London'], bodyFont: 'Frank Ruhl Libre' }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-jewish-sheva', 'Sheva brachot dinner invitation', 'jewish', 'rsvp', ['sheva brachot', 'dinner'],
  (W, H) => I.card(W, H, { media: { ref: S('st-lilies-navy'), inset: { t: 0.2, b: 0.2 } }, bg: '#1E3A68', ink: '#F4F6FA', accent: '#C9CDD3', frame: 'double', ornament: emblem('jewish', '#C9CDD3', '#E8A0A0'), capsFont: 'Cinzel',
    intro: 'PLEASE JOIN US FOR', title: 'Sheva\nbrachot', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 130, sub: 'seven blessings over dinner', lines: [{ caps: true, t: 'MONDAY 14 JUNE · 7 PM', c: '#F4F6FA' }, { t: 'In honour of Miriam & Daniel', c: '#F4F6FA' }] }), { style: 'serif' });

/* ---------- Muslim ---------- */
T('wed-trad-muslim-nikah', 'Nikah invitation, emerald and gold', 'muslim', 'invite', ['nikah', 'walima', 'emerald', 'gold', 'islamic'],
  (W, H) => I.card(W, H, { media: { ref: S('st-emerald-lanterns'), inset: { t: 0.2, b: 0.2, l: 0.17, r: 0.17 } }, bg: '#0E4D3E', bgLayer: bands('muslim', null, '#D8BC77', '#7FB3C9'), ink: '#FBF3E2', accent: '#E3C67E', frame: 'none', ornament: emblem('muslim', '#E3C67E', '#7FB3C9'), foil: 'gold',
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Aisha\n& Yusuf', ts: 190, sub: RLM + 'دعوتِ نکاح' + RLM, subF: 'Noto Nastaliq Urdu', subIt: false, subS: 48,
    lines: [{ caps: true, t: 'NIKAH · SATURDAY 10 APRIL 2027 · 4 PM' }, { caps: true, t: 'WALIMA · SUNDAY 11 APRIL · 7 PM' }, { t: 'The Pearl Banqueting Hall, Hyderabad', c: '#FBF3E2' }], capsS: 26 }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-muslim-walima', 'Walima invitation, arches', 'muslim', 'invite', ['walima', 'reception', 'arch'],
  (W, H) => I.card(W, H, { media: { ref: S('st-tuberose-white'), inset: { t: 0.2, b: 0.2 } }, bg: '#FBF8F1', ink: '#133A2E', accent: '#0E4D3E', frame: 'pill', ornament: emblem('muslim', '#B08A3A', '#2E6E8E'),
    intro: 'AISHA & YUSUF', title: 'Walima', tf: 'Great Vibes', ts: 260, sub: 'the wedding feast', lines: [{ caps: true, t: 'SUNDAY 11 APRIL 2027 · 7 PM' }, 'The Pearl Banqueting Hall, Hyderabad'] }), { style: 'serif' });

/* ---------- Chinese ---------- */
T('wed-trad-chinese-banquet', 'Chinese wedding banquet, red and gold', 'chinese', 'invite', ['double happiness', 'banquet', 'red', 'gold', 'tea ceremony'],
  (W, H) => I.card(W, H, { media: { ref: S('st-red-peony'), inset: { t: 0.22, b: 0.18 } }, bg: '#A8141C', bgLayer: bands('chinese', null, '#E3C67E'), ink: '#FFF4E8', accent: '#F1D58C', frame: 'none', foil: 'gold', capsFont: 'Noto Sans SC', capsW: 700, introLs: 0, introS: 170,
    intro: '囍', title: 'Mei & Jun', tf: 'Cinzel', tw: 600, ts: 130, sub: 'request the pleasure of your company at their wedding banquet', subF: 'Cormorant Garamond',
    lines: [{ t: 'Tea ceremony · 10 am', c: '#FFF4E8' }, { t: 'Banquet · Saturday 18 September 2027 · 7 pm', c: '#FFF4E8' }, { t: 'Jade Garden Restaurant, Singapore', c: '#FFF4E8' }] }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-chinese-tea', 'Tea ceremony card', 'chinese', 'rsvp', ['tea ceremony', 'family'],
  (W, H) => I.card(W, H, { media: { ref: S('st-red-peony'), inset: { t: 0.22, b: 0.18 }, over: { ink: '#FFF4E8', accent: '#F1D58C' } }, bg: '#FFF7EF', bgLayer: bands('chinese', null, '#A8141C'), ink: '#5A0F12', accent: '#A8141C', frame: 'none', capsFont: 'Noto Sans SC', capsW: 700, introLs: 0, introS: 110,
    intro: '囍', title: 'Tea ceremony', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 120, sub: 'honouring our elders', lines: ['Saturday 18 September · 10 am', 'The family home'] }), { style: 'serif' });

/* ---------- Buddhist and Jain ---------- */
T('wed-trad-buddhist-lotus', 'Buddhist wedding invitation, lotus', 'buddhist', 'invite', ['lotus', 'poruwa', 'blessing'],
  (W, H) => I.card(W, H, { media: { ref: S('st-lotus-cream'), inset: { t: 0.14, b: 0.28 } }, bg: '#FCF8F0', bgLayer: bands('buddhist', null, '#D27D25', '#DFA09B'), ink: '#3D2414', accent: '#76300F', frame: 'none', ornament: emblem('buddhist', '#D27D25', '#DFA09B'),
    intro: 'WITH THE BLESSINGS OF THE NOBLE TRIPLE GEM', title: 'Nadeesha\n& Kasun', tf: 'Great Vibes', ts: 200, sub: 'request the pleasure of your company at their wedding', lines: [{ caps: true, t: 'PORUWA CEREMONY · 10 AM' }, 'Saturday 23 January 2027', 'Lake Pavilion, Kandy'] }));
T('wed-trad-jain-vivah', 'Jain wedding invitation, lotus row', 'jain', 'invite', ['jain', 'vivah', 'lotus'],
  (W, H) => I.card(W, H, { media: { ref: S('st-marigold-saffron'), inset: { t: 0.17, b: 0.17, l: 0.17, r: 0.17 } }, bg: '#FFF0D6', bgLayer: bands('jain', '#93250F', '#D9981A', '#2E7D4F'), ink: '#4A2A0A', accent: '#93250F', frame: 'none', ornament: emblem('jain', '#93250F', '#D9981A'),
    intro: 'WITH THE BLESSINGS OF OUR ELDERS', title: 'Riddhi\n& Parth', tf: 'Yeseva One', ts: 160, sub: 'शुभ विवाह', subF: 'Tiro Devanagari Hindi', subIt: false, lines: [{ caps: true, t: 'VIVAH · SUNDAY 7 FEBRUARY 2027 · 11 AM' }, 'Shanti Vatika, Ahmedabad', 'Dinner and blessings before sunset'] }));

/* ---------- Parsi ---------- */
T('wed-trad-parsi-lagan', 'Parsi lagan invitation, chalk fish', 'parsi', 'invite', ['parsi', 'lagan', 'chalk', 'navjote'],
  (W, H) => I.card(W, H, { media: { ref: S('st-tuberose-white'), inset: { t: 0.2, b: 0.2 } }, bg: '#FFFFFF', bgLayer: bands('parsi', null, '#5A2A4E', '#7A9CB8'), ink: '#26303A', accent: '#5A2A4E', frame: 'none', ornament: emblem('parsi', '#B0904F', '#7A9CB8'),
    intro: 'WITH THE BLESSINGS OF AHURA MAZDA', title: 'Shirin\n& Farhad', ts: 200, sub: 'request the pleasure of your company on the auspicious occasion of their wedding', lines: [{ caps: true, t: 'LAGAN · SATURDAY 20 NOVEMBER 2027 · 6.30 PM' }, 'Cama Baug, Mumbai', 'Lagan nu bhonu to follow'] }));
T('wed-trad-parsi-madhavsaro', 'Madhavsaro invitation', 'parsi', 'rsvp', ['madhavsaro', 'adarni'],
  (W, H) => I.card(W, H, { media: { ref: S('st-tuberose-white'), inset: { t: 0.2, b: 0.2 } }, bg: '#F3F1EC', ink: '#26303A', accent: '#5A2A4E', frame: 'single', ornament: emblem('parsi', '#5A2A4E', '#B0904F'),
    intro: 'SHIRIN & FARHAD', title: 'Madhavsaro', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 120, sub: 'the planting of the madhavsaro', lines: ['Tuesday 16 November · 10 am', 'The family home, Dadar'] }), { style: 'serif' });

/* ---------- Nigerian ---------- */
T('wed-trad-nigerian-trad', 'Nigerian traditional engagement, aso-oke', 'nigerian', 'invite', ['traditional engagement', 'aso ebi', 'aso oke', 'yoruba', 'igbo'],
  (W, H) => I.card(W, H, { media: { ref: S('st-asooke-gold'), inset: { t: 0.22, b: 0.22 } }, bg: '#FFFDF8', bgLayer: bands('nigerian', null, '#4B1E6B', '#C1272D', '#C9961A'), ink: '#2A1B0E', accent: '#4B1E6B', frame: 'none', ornament: emblem('nigerian', '#C9961A', '#C1272D'),
    intro: 'WITH JOY AND THANKSGIVING, OUR FAMILIES INVITE YOU TO THE', title: 'Traditional\nengagement', tf: 'Yeseva One', ts: 140, sub: 'of Adaeze & Tunde', lines: [{ caps: true, t: 'SATURDAY 16 OCTOBER 2027 · 12 NOON' }, 'Eko Pavilion, Lagos', { caps: true, t: 'ASO EBI: PURPLE AND GOLD' }] }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-nigerian-white', 'Nigerian white wedding invitation', 'nigerian', 'invite', ['white wedding', 'church', 'holy matrimony'],
  (W, H) => I.card(W, H, { media: { ref: S('st-orchid-champagne'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 }, over: { foil: 'deep' } }, bg: '#FFFFFF', ink: '#2A1B0E', accent: '#C9961A', frame: 'deco', ornament: emblem('nigerian', 'gold', '#C1272D'), foil: 'gold',
    intro: 'TO GOD BE THE GLORY', title: 'Adaeze\n& Tunde', ts: 200, sub: 'as they join in holy matrimony', lines: [{ caps: true, t: 'SATURDAY 23 OCTOBER 2027 · 11 AM' }, 'Cathedral Church of Christ, Lagos', 'Reception to follow'] }));

/* ---------- Greek Orthodox ---------- */
T('wed-trad-greek-stefana', 'Greek Orthodox invitation, stefana', 'greek', 'invite', ['greek', 'orthodox', 'stefana', 'koumbaros', 'meander'],
  (W, H) => I.card(W, H, { media: { ref: S('st-olive-crowns'), inset: { t: 0.25, b: 0.2 } }, bg: '#FBFCFE', bgLayer: bands('greek', null, '#0D3B7A'), ink: '#102A4C', accent: '#0D3B7A', frame: 'none', ornament: emblem('greek', '#A8884A', '#6F8F5E'),
    intro: 'WITH THE BLESSING OF GOD', title: 'Eleni\n& Nikos', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 190, sub: 'Με την ευλογία του Θεού', subF: 'EB Garamond',
    lines: [{ caps: true, t: 'SACRAMENT OF HOLY MATRIMONY' }, 'Saturday 26 June 2027 · four o’clock', 'Saint Sophia Cathedral, Athens', 'Koumbaros: Giorgos Pappas'] }), { ultra: true, cats: WC.concat(['luxury']) });
T('wed-trad-greek-rsvp', 'Greek wedding RSVP card with code', 'greek', 'rsvp', ['rsvp', 'whatsapp', 'qr'],
  rsvpCard('greek', { media: { ref: S('st-olive-crowns') }, bg: '#FBFCFE', ink: '#102A4C', accent: '#0D3B7A', frame: 'single', tf: 'Cormorant Garamond' }, 'Eleni & Nikos', '+30 690 000 0000'), { style: 'serif' });

/* ---------- Civil and interfaith (inclusive wording) ---------- */
T('wed-trad-civil-courthouse', 'Courthouse wedding announcement', 'civil', 'invite', ['civil', 'courthouse', 'elopement', 'city hall', 'same-sex', 'inclusive'],
  (W, H) => I.card(W, H, { media: { ref: S('st-tulips-minimal'), inset: { t: 0.12, b: 0.26 } }, bg: '#FFFFFF', ink: '#1D1D1F', accent: '#2F3E46', frame: 'single', ornament: emblem('civil', '#8C7B6B'), capsFont: 'Jost', capsW: 500, bodyFont: 'Jost',
    intro: 'JOIN US AS WE MAKE IT OFFICIAL', title: 'Alex\n& Sam', tf: 'Italiana', ts: 220, sub: 'are getting married', subIt: false, lines: [{ caps: true, t: 'FRIDAY 3 SEPTEMBER 2027 · 11 AM' }, 'City Hall, Room 201', 'Lunch to follow at Marlow & Sons'] }), { style: 'minimal' });
T('wed-trad-civil-two-brides', 'Inclusive wedding invitation, sage', 'civil', 'invite', ['same-sex', 'inclusive', 'two brides', 'garden'],
  (W, H) => I.card(W, H, { media: { ref: S('st-sage-ranunculus'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 } }, bg: '#F1F0EC', ink: '#1D1D1F', accent: '#5E7A62', frame: 'pill', ornament: emblem('interfaith', '#5E7A62', '#A9BBA2'),
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Maya\n& Priya', tf: 'Great Vibes', ts: 230, sub: 'invite you to celebrate their marriage', lines: [{ caps: true, t: 'SATURDAY 14 AUGUST 2027 · 3 PM' }, 'The Walled Garden, Kent'] }), { style: 'organic' });
T('wed-trad-interfaith', 'Interfaith wedding invitation', 'interfaith', 'invite', ['interfaith', 'fusion', 'two traditions'],
  (W, H) => I.card(W, H, { media: { ref: S('st-pressed-flowers'), inset: { t: 0.18, b: 0.18, l: 0.16, r: 0.16 } }, bg: '#F0E8EF', bgLayer: bands('interfaith', null, '#4A2E5C'), ink: '#2F2537', accent: '#4A2E5C', frame: 'none', ornament: emblem('interfaith', '#B08F5C', '#8FA88F'),
    intro: 'TWO FAMILIES, TWO TRADITIONS, ONE CELEBRATION', title: 'Leah\n& Omar', tf: 'Pinyon Script', ts: 210, sub: 'invite you to celebrate their marriage', lines: [{ caps: true, t: 'SUNDAY 19 SEPTEMBER 2027 · 3 PM' }, 'Harbourside Hall, Toronto', 'A ceremony honouring both our traditions'] }));

/* ---------- Second cards for the traditions with one invitation above ---------- */
T('wed-trad-catholic-rsvp', 'Catholic wedding RSVP card with code', 'catholic', 'rsvp', ['rsvp', 'whatsapp', 'qr'],
  rsvpCard('catholic', { media: { ref: S('st-tuberose-white') }, bg: '#FBF8F2', ink: '#2A2633', accent: '#26294F', frame: 'single', tf: 'Pinyon Script' }, 'Lucia & Mateo', '+353 85 000 0000'), { style: 'serif' });
T('wed-trad-hindu-south-engagement', 'Nichayathartham invitation', 'hindu-south', 'rsvp', ['nichayathartham', 'engagement', 'tamil'],
  (W, H) => I.card(W, H, { media: { ref: S('st-banana-jasmine'), inset: { t: 0.2, b: 0.18, l: 0.2, r: 0.2 }, over: { ink: '#3B1E10', accent: '#0F4A3A' } }, bg: '#0F4A3A', bgLayer: bands('hindu-south', null, '#E8B021', '#C8102E'), ink: '#FFF9EC', accent: '#F1D58C', frame: 'none', ornament: emblem('hindu-south', '#E8B021', '#F2A0A8'),
    intro: 'MEENAKSHI & KARTHIK', title: 'Nichayathartham', tf: 'Cormorant Garamond', tw: 600, tit: true, ts: 110, sub: 'the formal engagement', lines: [{ caps: true, t: 'WEDNESDAY 20 JANUARY · 10 AM' }, { t: 'Sri Kalyana Mandapam, Madurai', c: '#FFF9EC' }] }), { style: 'serif' });
T('wed-trad-buddhist-blessing', 'Buddhist blessing ceremony card', 'buddhist', 'rsvp', ['blessing', 'chanting', 'lotus'],
  (W, H) => I.card(W, H, { media: { ref: S('st-lotus-cream'), inset: { t: 0.14, b: 0.28 }, over: { ink: '#3D2414', accent: '#76300F' } }, bg: '#76300F', ink: '#FCF3E6', accent: '#F2C28B', frame: 'double', ornament: emblem('buddhist', '#F2C28B', '#F0C2BE'), capsFont: 'Cinzel',
    intro: 'NADEESHA & KASUN', title: 'Blessing ceremony', tf: 'Cormorant Garamond', tw: 600, tit: true, ts: 110, sub: 'morning chanting and blessings', lines: [{ caps: true, t: 'SATURDAY 23 JANUARY · 8 AM', c: '#FCF3E6' }, { t: 'Lake Pavilion, Kandy', c: '#FCF3E6' }] }), { style: 'serif' });
T('wed-trad-jain-mehndi-story', 'Jain mehndi invitation story', 'jain', 'story', ['mehndi', 'story', 'jain'],
  (W, H) => I.card(W, H, { media: { ref: S('st-marigold-saffron'), inset: { t: 0.16, b: 0.16, l: 0.16, r: 0.16 } }, bg: '#FFFDF6', bgLayer: bands('jain', null, '#D9981A', '#2E7D4F'), ink: '#4A2A0A', accent: '#93250F', frame: 'none', ornament: emblem('jain', '#2E7D4F', '#D9981A'),
    intro: 'RIDDHI & PARTH', title: 'Mehndi', tf: 'Great Vibes', ts: 300, sub: 'An afternoon of henna and music', subS: 54, lines: [{ caps: true, t: 'SATURDAY 6 FEBRUARY · 4 PM' }, 'Shanti Vatika, Ahmedabad'], lineS: 54, capsS: 40, introS: 36 }), { style: 'organic' });
T('wed-trad-interfaith-rsvp', 'Interfaith wedding RSVP card with code', 'interfaith', 'rsvp', ['rsvp', 'whatsapp', 'qr'],
  rsvpCard('interfaith', { media: { ref: S('st-pressed-flowers') }, bg: '#F0E8EF', ink: '#2F2537', accent: '#4A2E5C', frame: 'single', tf: 'Pinyon Script' }, 'Leah & Omar', '+1 416 555 0100'), { style: 'serif' });

/* ---------- Party RSVP with a live code (RSVP for the party collection) ---------- */
add({ id: 'party-rsvp-whatsapp', name: 'Party RSVP card with WhatsApp code', size: 'rsvp', style: 'playful', cats: ['party', 'invitations'], tags: ['rsvp', 'whatsapp', 'qr', 'birthday'], brand: '',
  build: rsvpCard('', { media: { ref: S('st-balloons-bright'), veil: 'rgba(255,243,224,.6)' }, bg: '#FFF3E0', ink: '#2A1838', accent: '#E8445A', frame: 'none', decor: 'confetti', tf: 'Righteous', tw: 400 }, 'Zoe’s 7th birthday', '+44 7700 900456') });

module.exports = {};
