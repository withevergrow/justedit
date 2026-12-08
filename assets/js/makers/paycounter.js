/* Quick maker: shop payment display (paycounter). Print-ready UPI QR counter displays a shopkeeper prints at home:
   A6 and A5 table tents (both faces on one sheet, the top one turned, a dashed fold line), an A4 wall poster, a 4×6 in
   counter standee and a sheet of six 85 mm stickers. 15 designs: premium (boutique, jeweller, café), cheerful shop
   (kirana, general store, two bright "payments app" colour looks of our own), minimal modern, festive, regional script,
   and an ink-saving black-and-white one; any design also prints in black and white.
   The code is the standard UPI link (the same string as the Scan to pay maker, LE.makers.payPayload). No company
   logos are bundled (docs/QR.md "UPI app logos"): the words say "Scan & pay with any UPI app", and an "acceptance
   logos" slot takes the official decals a shopkeeper's bank or payment provider gave them. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var UPI_RE = '^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.]{1,63}$';
  function upiLink(v) {
    var id = String(v.upiId || '').trim(), name = String(v.payee || v.shop || '').trim();
    if (!id || !name || !new RegExp(UPI_RE).test(id)) return '';
    /* The same string as payposter's (tests/makers.test.js checks it). */
    if (M.payPayload) return M.payPayload({ mode: 'upi', upiId: id, payee: name, amount: v.amount, note: v.note });
    var s = 'upi://pay?pa=' + id + '&pn=' + encodeURIComponent(name);
    if (v.amount) s += '&am=' + Number(v.amount).toFixed(2);
    s += '&cu=INR';
    if (v.note) s += '&tn=' + encodeURIComponent(v.note);
    return s;
  }
  function rupees(a) { return '₹' + Number(a).toLocaleString('en-IN', { minimumFractionDigits: Number(a) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  /* "Scan & pay with any UPI app" in the regional languages the font library draws (docs/FONTS.md), with a family made for each script. */
  var LANG = {
    hi: ['Hindi', 'किसी भी UPI ऐप से स्कैन करें और भुगतान करें', 'Baloo 2'],
    mr: ['Marathi', 'कोणत्याही UPI ॲपने स्कॅन करा आणि पैसे भरा', 'Baloo 2'],
    bn: ['Bengali', 'যেকোনো UPI অ্যাপ দিয়ে স্ক্যান করে পেমেন্ট করুন', 'Baloo Da 2'],
    ta: ['Tamil', 'எந்த UPI செயலியிலும் ஸ்கேன் செய்து பணம் செலுத்துங்கள்', 'Baloo Thambi 2'],
    te: ['Telugu', 'ఏదైనా UPI యాప్‌తో స్కాన్ చేసి చెల్లించండి', 'Baloo Tammudu 2'],
    kn: ['Kannada', 'ಯಾವುದೇ UPI ಆ್ಯಪ್ ಮೂಲಕ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಪಾವತಿಸಿ', 'Baloo Tamma 2'],
    ml: ['Malayalam', 'ഏത് UPI ആപ്പിലും സ്കാൻ ചെയ്ത് പണമടയ്ക്കൂ', 'Baloo Chettan 2'],
    gu: ['Gujarati', 'કોઈપણ UPI એપથી સ્કેન કરો અને ચુકવણી કરો', 'Baloo Bhai 2'],
    pa: ['Punjabi', 'ਕਿਸੇ ਵੀ UPI ਐਪ ਨਾਲ ਸਕੈਨ ਕਰੋ ਅਤੇ ਭੁਗਤਾਨ ਕਰੋ', 'Baloo Paaji 2']
  };
  var SCRIPT_FONT = [[/[ऀ-ॿ]/, 'Baloo 2'], [/[ঀ-৿]/, 'Baloo Da 2'], [/[஀-௿]/, 'Baloo Thambi 2'], [/[ఀ-౿]/, 'Baloo Tammudu 2'], [/[ಀ-೿]/, 'Baloo Tamma 2'], [/[ഀ-ൿ]/, 'Baloo Chettan 2'], [/[઀-૿]/, 'Baloo Bhai 2'], [/[਀-੿]/, 'Baloo Paaji 2']];
  function localLine(v) {
    var own = String(v.localText || '').trim();
    if (own) { var f = SCRIPT_FONT.filter(function (p) { return p[0].test(own); })[0]; return { text: own, font: f ? f[1] : 'Noto Sans' }; }
    var L = LANG[v.lang];
    return L ? { text: L[1], font: L[2] } : null;
  }

  /* ---------- the designs: plain data ---------- */
  var LUX = 'luxury';
  /* band: a colour band holds the shop name. frame: double | single | corners | none. orn: an ornament (see ornament()).
     tile: the code's surround (gold | plain | round | thick). */
  var D = [
    { id: 'boutique', name: 'Luxury boutique', group: LUX, hint: 'Ivory, a fine double frame, Cormorant and a gold-edged code', bg: '#F6F1E7', ink: '#1C1915', muted: '#62584B', acc: '#9C7A45', head: 'Cormorant Garamond', hw: 600, hi: true, body: 'Jost', bw: 400, mono: 'Jost', track: 0.28, frame: 'double', tile: 'gold', orn: 'lozenge', caps: true },
    { id: 'jeweller', name: 'Jeweller', group: LUX, hint: 'Black lacquer, Cinzel capitals and gold corners', bg: '#0E0D0C', ink: '#F4EEE2', muted: '#C9BFAE', acc: '#CDAA6A', head: 'Cinzel', hw: 600, body: 'Montserrat', bw: 500, mono: 'Montserrat', track: 0.3, frame: 'corners', tile: 'gold', orn: 'lozenge', caps: true },
    { id: 'cafe', name: 'Café', group: LUX, hint: 'Cream and espresso, a striped awning and Fraunces italics', bg: '#F7EEDF', ink: '#2E1E14', muted: '#6A4F3B', acc: '#8A4B2A', head: 'Fraunces', hw: 700, hi: true, body: 'DM Sans', bw: 700, mono: 'JetBrains Mono', frame: 'none', tile: 'round', orn: 'awning' },
    { id: 'kirana', name: 'Kirana bright', group: 'shop', hint: 'Sunny yellow, a green band and bunting: readable across the shop', bg: '#FFF6D6', ink: '#14301F', muted: '#3E5446', acc: '#0F6B3C', band: true, head: 'Poppins', hw: 800, body: 'Poppins', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'thick', orn: 'bunting' },
    { id: 'general', name: 'General store', group: 'shop', hint: 'White, a bold red band and huge type', bg: '#FFFFFF', ink: '#141414', muted: '#454545', acc: '#C8102E', band: true, head: 'Archivo Black', hw: 400, body: 'Inter', bw: 700, mono: 'JetBrains Mono', frame: 'none', tile: 'thick', caps: true },
    { id: 'sky', name: 'Sky blue counter', group: 'shop', hint: 'A bright blue band and a cyan glow, our own colour look', bg: '#F2F8FF', ink: '#0A2540', muted: '#3D5675', acc: '#0B5FD9', band: true, head: 'Plus Jakarta Sans', hw: 800, body: 'Plus Jakarta Sans', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'round', orn: 'glow', glow: '#22C3EE' },
    { id: 'violet', name: 'Violet counter', group: 'shop', hint: 'A deep violet band and soft lilac, our own colour look', bg: '#F6F2FF', ink: '#24104F', muted: '#4F3F78', acc: '#5B2BB5', band: true, head: 'Outfit', hw: 800, body: 'Outfit', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'round', orn: 'glow', glow: '#B794F6' },
    { id: 'mint', name: 'Fresh mint', group: 'shop', hint: 'Pharmacy and greengrocer green with a soft wave', bg: '#EFFAF4', ink: '#0B3B2A', muted: '#2F5A49', acc: '#0F7B55', head: 'Bricolage Grotesque', hw: 800, body: 'DM Sans', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'round', orn: 'wave' },
    { id: 'minimal', name: 'Minimal', group: 'modern', hint: 'White, black Inter, one hairline: calm and modern', bg: '#FFFFFF', ink: '#111111', muted: '#4D4D4D', acc: '#111111', head: 'Inter', hw: 700, body: 'Inter', bw: 500, mono: 'JetBrains Mono', frame: 'single', tile: 'plain', left: false },
    { id: 'mono', name: 'Bold black', group: 'modern', hint: 'A black poster with a white code card, impossible to miss', bg: '#0B0B0C', ink: '#FFFFFF', muted: '#CFCFD4', acc: '#FFD43B', head: 'Archivo Black', hw: 400, body: 'Inter', bw: 700, mono: 'JetBrains Mono', frame: 'none', tile: 'card', caps: true },
    { id: 'swiss', name: 'Swiss grid', group: 'modern', hint: 'Flush left, a red square and strong rules', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', head: 'Inter Tight', hw: 800, body: 'Inter Tight', bw: 600, mono: 'IBM Plex Mono', frame: 'none', tile: 'plain', orn: 'swiss', left: true },
    { id: 'diya', name: 'Festive marigold', group: 'festive', hint: 'Deep maroon with a marigold garland for festival days', bg: '#5A0F1E', ink: '#FFF4E0', muted: '#F2D8B5', acc: '#F5A623', head: 'Playfair Display', hw: 700, hi: true, body: 'Jost', bw: 500, mono: 'Jost', frame: 'single', tile: 'gold', orn: 'marigold' },
    { id: 'rangoli', name: 'Rangoli', group: 'festive', hint: 'Teal with petal rosettes in the corners', bg: '#0E4F57', ink: '#FFFFFF', muted: '#D5EEF0', acc: '#FFB547', head: 'Baloo 2', hw: 800, body: 'Baloo 2', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'round', orn: 'rangoli' },
    { id: 'bharat', name: 'Regional bold', group: 'regional', hint: 'Your language first, in large friendly letters (Hindi unless you pick another)', bg: '#FFF8EC', ink: '#2B1A0E', muted: '#5C4532', acc: '#B23A0A', band: true, head: 'Baloo 2', hw: 800, body: 'Baloo 2', bw: 600, mono: 'JetBrains Mono', frame: 'none', tile: 'thick', regional: true, orn: 'bunting' },
    { id: 'ink', name: 'Ink saver (black and white)', group: 'print', hint: 'Outlines only: prints sharp on any home printer and uses almost no ink', bg: '#FFFFFF', ink: '#000000', muted: '#2B2B2B', acc: '#000000', head: 'Plus Jakarta Sans', hw: 800, body: 'Inter', bw: 600, mono: 'JetBrains Mono', frame: 'single', tile: 'plain', inkSaver: true }
  ];
  var BY = {};
  D.forEach(function (d) { BY[d.id] = d; });

  /* Black and white for a home printer: no colour, no filled bands, every word on white. */
  function bwTheme(T) { return Object.assign({}, T, { bg: '#FFFFFF', ink: '#000000', muted: '#2B2B2B', acc: '#000000', glow: null, band: false, bandLine: !!T.band, inkSaver: true, orn: T.orn === 'glow' || T.orn === 'wave' || T.orn === 'awning' ? null : T.orn }); }

  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  /* Ornaments as one SVG layer each, drawn in face units. */
  function ornament(kind, w, h, u, T, C) {
    var out = '', i;
    if (kind === 'marigold') {
      var n = Math.round(w / (3.2 * u)), step = w / n;
      for (i = 0; i <= n; i++) {
        var x = i * step, sag = Math.sin(Math.PI * i / n) * 2.4 * u;
        out += '<circle cx="' + r1(x) + '" cy="' + r1(2.4 * u + sag) + '" r="' + r1(1.5 * u) + '" fill="' + (i % 2 ? '#F5A623' : '#FFC93C') + '"/>';
        out += '<circle cx="' + r1(x) + '" cy="' + r1(h - 2.4 * u - sag) + '" r="' + r1(1.5 * u) + '" fill="' + (i % 2 ? '#FFC93C' : '#F5A623') + '"/>';
        if (i % 3 === 1) { out += '<path d="M' + r1(x) + ' ' + r1(4.6 * u + sag) + 'q' + r1(0.9 * u) + ' ' + r1(1.8 * u) + ' 0 ' + r1(3.4 * u) + 'q' + r1(-0.9 * u) + ' ' + r1(-1.6 * u) + ' 0 ' + r1(-3.4 * u) + 'z" fill="#2F8F46"/>'; }
      }
      return svgDoc(w, h, out);
    }
    if (kind === 'rangoli') {
      var R = Math.min(w, h) * 0.16;
      [[0, 0], [w, 0], [0, h], [w, h]].forEach(function (p) {
        for (var k = 0; k < 8; k++) out += '<ellipse cx="' + r1(p[0]) + '" cy="' + r1(p[1] - R * 0.55) + '" rx="' + r1(R * 0.22) + '" ry="' + r1(R * 0.55) + '" transform="rotate(' + (k * 45) + ' ' + r1(p[0]) + ' ' + r1(p[1]) + ')" fill="' + (k % 2 ? T.acc : '#FF6F61') + '" fill-opacity=".9"/>';
        out += '<circle cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="' + r1(R * 0.22) + '" fill="#FFFFFF"/>';
        out += '<circle cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="' + r1(R * 1.25) + '" fill="none" stroke="' + T.acc + '" stroke-width="' + r1(0.35 * u) + '" stroke-dasharray="' + r1(0.6 * u) + ' ' + r1(0.9 * u) + '"/>';
      });
      return svgDoc(w, h, out);
    }
    if (kind === 'bunting') {
      var nb = Math.max(6, Math.round(w / (7 * u))), bw = w / nb, cols = ['#E8590C', '#FFD43B', '#2F9E44', '#1C7ED6', '#D6336C'];
      out += '<path d="M0 ' + r1(0.6 * u) + 'Q' + r1(w / 2) + ' ' + r1(3.2 * u) + ' ' + r1(w) + ' ' + r1(0.6 * u) + '" fill="none" stroke="' + T.muted + '" stroke-width="' + r1(0.25 * u) + '"/>';
      for (i = 0; i < nb; i++) { var x0 = i * bw, y0 = 0.6 * u + Math.sin(Math.PI * (i + 0.5) / nb) * 2.6 * u; out += '<path d="M' + r1(x0 + 0.5 * u) + ' ' + r1(y0) + 'H' + r1(x0 + bw - 0.5 * u) + 'L' + r1(x0 + bw / 2) + ' ' + r1(y0 + 5 * u) + 'Z" fill="' + cols[i % cols.length] + '"/>'; }
      return svgDoc(w, 8 * u, out);
    }
    if (kind === 'awning') {
      var na = 9, sw = w / na;
      for (i = 0; i < na; i++) out += '<path d="M' + r1(i * sw) + ' 0H' + r1((i + 1) * sw) + 'V' + r1(h * 0.7) + 'A' + r1(sw / 2) + ' ' + r1(h * 0.3) + ' 0 0 1 ' + r1(i * sw) + ' ' + r1(h * 0.7) + 'Z" fill="' + (i % 2 ? '#FFFDF8' : T.acc) + '"/>';
      return svgDoc(w, h, out);
    }
    if (kind === 'wave') return svgDoc(w, h, '<path d="M0 ' + r1(h * 0.45) + 'C' + r1(w * 0.25) + ' ' + r1(h * 0.05) + ' ' + r1(w * 0.55) + ' ' + r1(h * 0.95) + ' ' + r1(w) + ' ' + r1(h * 0.35) + 'V' + r1(h) + 'H0Z" fill="' + T.acc + '" fill-opacity=".14"/><path d="M0 ' + r1(h * 0.7) + 'C' + r1(w * 0.3) + ' ' + r1(h * 0.35) + ' ' + r1(w * 0.6) + ' ' + r1(h * 1.05) + ' ' + r1(w) + ' ' + r1(h * 0.6) + 'V' + r1(h) + 'H0Z" fill="' + T.acc + '" fill-opacity=".22"/>');
    if (kind === 'lozenge') { var c = w / 2, m = h / 2, d = h * 0.32; return svgDoc(w, h, '<path d="M0 ' + r1(m) + 'H' + r1(c - d * 2.6) + 'M' + r1(c + d * 2.6) + ' ' + r1(m) + 'H' + r1(w) + '" stroke="' + T.acc + '" stroke-width="' + r1(Math.max(0.6, h * 0.06)) + '"/><path d="M' + r1(c) + ' ' + r1(m - d) + 'L' + r1(c + d) + ' ' + r1(m) + 'L' + r1(c) + ' ' + r1(m + d) + 'L' + r1(c - d) + ' ' + r1(m) + 'Z" fill="' + T.acc + '"/>'); }
    return '';
  }
  function corners(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" stroke-linecap="square" fill="none"/>');
  }
  /* A phone with a scan frame: our own drawing of "scan with your phone", no app's artwork. */
  function scanIcon(c, bg) {
    return svgDoc(24, 24, '<rect x="6.5" y="1.5" width="11" height="21" rx="2.4" fill="' + bg + '" stroke="' + c + '" stroke-width="1.6"/><path d="M9.3 7.2V5.8h1.4M14.7 5.8h-1.4M9.3 12.4v1.4h1.4M14.7 13.8V12.4" stroke="' + c + '" stroke-width="1.4" fill="none" stroke-linecap="round"/><rect x="10.6" y="8.4" width="2.8" height="2.8" fill="' + c + '"/><path d="M10.5 19.2h3" stroke="' + c + '" stroke-width="1.4" stroke-linecap="round"/>');
  }

  /* ---------- one face (local coordinates 0..w, 0..h) ---------- */
  function face(env, v, T, w, h, kind) {
    var C = env.color, L = [], u = Math.min(w, h) / 100, code = upiLink(v);
    var land = kind === 'land', sq = kind === 'square';
    var under = T.bg, ink = C.readable(under, [T.ink, '#111111', '#FFFFFF']), muted = C.ensure(T.muted, under, 4.5), acc = C.ensure(T.acc, under, 4.5);
    var bandC = T.band ? T.acc : null, bandInk = bandC ? C.readable(bandC, ['#FFFFFF', '#111111']) : ink;
    var R = sq ? 6 * u : 0;
    L.push(env.rect({ id: 'face', name: 'Background', x: 0, y: 0, w: w, h: h, radius: R, fill: T.glow ? { type: 'linear', angle: 160, colors: [T.bg, C.mix(T.bg, T.glow, 0.18)] } : T.bg }));
    var M = (sq ? 7 : land ? 6 : 7) * u + (T.orn === 'rangoli' && !sq ? 4 * u : 0);
    /* decoration under the words */
    if (T.orn === 'glow' && !sq) {
      L.push(env.ellipse({ id: 'glow', name: 'Glow', x: w - 40 * u, y: -22 * u, w: 70 * u, h: 70 * u, fill: { type: 'radial', colors: [C.rgba(T.glow, 0.35), C.rgba(T.glow, 0)] } }));
      L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: -30 * u, y: h - 46 * u, w: 70 * u, h: 70 * u, fill: { type: 'radial', colors: [C.rgba(T.acc, 0.18), C.rgba(T.acc, 0)] } }));
    }
    if (T.orn === 'wave' && !sq) L.push(env.svg({ id: 'wave', name: 'Wave', markup: ornament('wave', w, 22 * u, u, T, C), x: 0, y: h - 22 * u, w: w, h: 22 * u }));
    if (T.orn === 'rangoli') L.push(env.svg({ id: 'rangoli', name: 'Rangoli corners', markup: ornament('rangoli', w, h, u, T, C), x: 0, y: 0, w: w, h: h }));
    if (T.orn === 'marigold' && !sq) L.push(env.svg({ id: 'garland', name: 'Marigold garland', markup: ornament('marigold', w, h, u, T, C), x: 0, y: 0, w: w, h: h }));
    var fi = (sq ? 3 : 3.4) * u, sw = Math.max(2, 0.28 * u);
    if (T.frame === 'single' || T.frame === 'double') {
      L.push(env.rect({ id: 'frame', name: 'Frame', x: fi, y: fi, w: w - 2 * fi, h: h - 2 * fi, radius: R ? R - fi : 0, fill: { type: 'none' }, stroke: { width: T.inkSaver ? Math.max(3, 0.5 * u) : sw, color: T.inkSaver ? '#000000' : T.acc } }));
      if (T.frame === 'double') L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 1.4 * u, y: fi + 1.4 * u, w: w - 2 * fi - 2.8 * u, h: h - 2 * fi - 2.8 * u, radius: R ? R - fi - 1.4 * u : 0, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 0.14 * u), color: T.acc } }));
    } else if (T.frame === 'corners') L.push(env.svg({ id: 'frame', name: 'Corner frame', markup: corners(w - 2 * fi, h - 2 * fi, 12 * u, T.acc, 0.6 * u), x: fi, y: fi, w: w - 2 * fi, h: h - 2 * fi }));

    /* header: the shop's name (and logo), on a colour band or on the page */
    var top = M, bandH = 0;
    if ((T.band || T.bandLine) && !land) {
      bandH = (sq ? 17 : 15) * u;
      if (T.band && sq) { L.push(env.rect({ id: 'band', name: 'Name band', x: 0, y: 0, w: w, h: bandH, radius: R, fill: bandC })); L.push(env.rect({ id: 'band', name: 'Name band', x: 0, y: bandH / 2, w: w, h: bandH / 2, fill: bandC })); }
      else if (T.band) L.push(env.rect({ id: 'band', name: 'Name band', x: 0, y: 0, w: w, h: bandH, fill: bandC }));
      else L.push(env.rect({ id: 'band', name: 'Name band', x: fi, y: fi, w: w - 2 * fi, h: bandH - fi, fill: { type: 'none' }, stroke: { width: Math.max(3, 0.5 * u), color: '#000000' } }));
      top = bandH + (sq ? 4 : 5) * u;
    }
    if (T.orn === 'awning' && !sq && !land) { L.push(env.svg({ id: 'awning', name: 'Awning', markup: ornament('awning', w, 13 * u, u, T, C), x: 0, y: 0, w: w, h: 13 * u })); top = 17 * u; }
    if (T.orn === 'bunting' && !sq) { var by = bandH || 0; L.push(env.svg({ id: 'bunting', name: 'Bunting', markup: ornament('bunting', w, h, u, T, C), x: 0, y: by, w: w, h: 8 * u })); if (!land) top = by + 9 * u; }
    if (T.orn === 'swiss') L.push(env.rect({ id: 'square', name: 'Red square', x: M, y: M, w: 6 * u, h: 6 * u, fill: T.acc }));

    var loc = localLine(v), regional = T.regional && !loc ? { text: LANG.hi[1], font: LANG.hi[2] } : loc;
    var al = T.left && !sq ? 'left' : 'center', caps = !!T.caps;
    var shop = v.shop || 'Your shop';

    function shopLayer(x, y, ww, s, onBand, hh) {
      return env.text({ id: 'shop', name: 'Shop name', text: shop, x: x, y: y, w: ww, h: hh, valign: hh ? 'middle' : undefined, font: T.head, weight: T.hw, italic: !!T.hi && !caps, size: (sq ? 7.5 : 8.5) * u * s, min: 2.6 * u, maxLines: 2, uppercase: caps, tracking: caps ? Math.min(T.track || 0.06, 0.12) : 0, lineHeight: 1.05, align: al, color: onBand ? bandInk : (T.lux || caps ? acc : ink), balance: al === 'center' });
    }
    function logoLayer(x, y, box) {
      if (!v.logo) return null;
      var s = env.imageSize ? env.imageSize(v.logo) : null, lw = box, lh = box;
      if (s) { var k = Math.min(box / s.w, box / s.h); lw = s.w * k; lh = s.h * k; }
      return env.photo({ id: 'logo', name: 'Shop logo', src: v.logo, x: x + (box - lw) / 2, y: y + (box - lh) / 2, w: lw, h: lh, label: 'Shop logo' });
    }
    function codeBlock(x, y, q) {
      var out = [], tl = T.tile, e = tl === 'plain' ? (T.inkSaver ? 1.6 * u : 0) : tl === 'thick' ? 2.2 * u : 1.8 * u, white = '#FFFFFF';
      if (!code) {
        out.push(env.rect({ id: 'qr-placeholder', name: 'Code goes here', x: x, y: y, w: q, h: q, fill: white, stroke: { width: Math.max(2, 0.4 * u), color: '#8A8A8A', dash: [1.6 * u, 1.2 * u] }, radius: 2 * u }));
        var ph = env.text({ id: 'qr-hint', name: 'Code hint', text: 'Add your UPI ID to make the code', x: x + q * 0.12, y: 0, w: q * 0.76, font: 'Inter', weight: 700, size: 4 * u, min: 2 * u, maxLines: 3, align: 'center', color: '#4A4A4A', balance: true });
        ph.y = y + (q - ph.h) / 2; out.push(ph);
        return out;
      }
      var qx = x + e, qy = y + e, qq = q - 2 * e;
      if (tl === 'gold') {
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x, y: y, w: q, h: q, fill: white }));
        out.push(env.rect({ id: 'qr-frame', name: 'Code frame', x: x - 1.2 * u, y: y - 1.2 * u, w: q + 2.4 * u, h: q + 2.4 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.25 * u), color: T.acc } }));
      } else if (tl === 'thick') {
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x, y: y, w: q, h: q, radius: 2.4 * u, fill: white, stroke: { width: Math.max(3, 0.7 * u), color: T.inkSaver ? '#000000' : C.ensure(T.acc, under, 3) } }));
      } else if (tl === 'card') {
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x - 1.5 * u, y: y - 1.5 * u, w: q + 3 * u, h: q + 3 * u, radius: 3 * u, fill: white }));
      } else if (tl === 'round') {
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x, y: y, w: q, h: q, radius: 3 * u, fill: white, stroke: C.contrast(under, white) < 1.3 ? { width: Math.max(2, 0.3 * u), color: C.mix(white, T.ink, 0.18) } : null, shadow: T.inkSaver ? null : { color: 'rgba(0,0,0,.14)', blur: 3 * u, x: 0, y: 0.8 * u } }));
      } else if (T.inkSaver || C.contrast(under, white) < 1.3) {
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x, y: y, w: q, h: q, radius: 1.5 * u, fill: white, stroke: { width: Math.max(2, 0.3 * u), color: T.inkSaver ? '#000000' : C.mix(white, T.ink, 0.25) } }));
      }
      out.push(env.qr(code, { id: 'qr', name: 'UPI QR code', x: qx, y: qy, w: qq, h: qq, color: '#000000', background: white, quiet: 4, level: 'M' }));
      return out;
    }
    /* A stack of blocks, measured at scale s, placed from y0 in a column. */
    function stackText(x, ww, s, onBand) {
      var items = [];
      var head = v.head || 'Scan & pay', line = v.line || 'with any UPI app';
      /* Regional designs put the person's language first, large. */
      if (T.regional && regional) items.push({ make: function (y) { return env.text({ id: 'regional', name: 'Regional line', text: regional.text, x: x, y: y, w: ww, font: regional.font, weight: 700, size: (land ? 7.4 : sq ? 6 : 8.6) * u * s, min: 2.6 * u, maxLines: 3, align: al, color: ink, balance: al === 'center', lineHeight: 1.22 }); }, gap: 2.2 });
      items.push({ make: function (y) { return env.text({ id: 'heading', name: 'Heading', text: head, x: x, y: y, w: ww, font: T.head, weight: T.hw, italic: !!T.hi, size: (land ? 13 : sq ? 9 : 12) * u * s, min: 3.4 * u, maxLines: 2, uppercase: caps, lineHeight: 1.02, tracking: caps ? 0.01 : -0.015, align: al, color: ink, balance: al === 'center' }); }, gap: 1.2 });
      items.push({ make: function (y) { return env.text({ id: 'tagline', name: 'Tagline', text: line, x: x, y: y, w: ww, font: T.body, weight: T.bw || 600, size: (land ? 5.4 : sq ? 4.6 : 5.2) * u * s, min: 2.2 * u, maxLines: 2, align: al, color: acc, balance: al === 'center' }); }, gap: 2.4 });
      if (regional && !T.regional) items.push({ make: function (y) { return env.text({ id: 'regional', name: 'Regional line', text: regional.text, x: x, y: y, w: ww, font: regional.font, weight: 600, size: (land ? 5 : 4.8) * u * s, min: 2.2 * u, maxLines: 2, align: al, color: muted, balance: al === 'center', lineHeight: 1.25 }); }, gap: 2.4 });
      return items;
    }
    function idItems(x, ww, s) {
      var items = [];
      if (v.amount) items.push({ make: function (y) { return env.text({ id: 'amount', name: 'Amount', text: 'Pay ' + rupees(v.amount), x: x, y: y, w: ww, font: T.head, weight: T.hw, size: (land ? 7 : 6.6) * u * s, min: 3 * u, maxLines: 1, align: al, color: ink }); }, gap: 1.4 });
      if (v.upiId) items.push({ make: function (y) { return env.text({ id: 'upi-id', name: 'UPI ID', text: 'UPI ID: ' + v.upiId, x: x, y: y, w: ww, font: T.mono, weight: 700, size: (land ? 4.2 : sq ? 3.6 : 4.2) * u * s, min: 1.6 * u, maxLines: 1, align: al, color: ink }); }, gap: 1 });
      if (v.payee && v.payee !== v.shop) items.push({ make: function (y) { return env.text({ id: 'payee', name: 'Payee name', text: 'Account name: ' + v.payee, x: x, y: y, w: ww, font: T.body, weight: 500, size: 3.2 * u * s, min: 1.6 * u, maxLines: 1, align: al, color: muted }); }, gap: 1 });
      if (v.note) items.push({ make: function (y) { return env.text({ id: 'note', name: 'Payment note', text: v.note, x: x, y: y, w: ww, font: T.body, weight: 500, size: 3.2 * u * s, min: 1.6 * u, maxLines: 1, align: al, color: muted }); }, gap: 1 });
      return items;
    }
    function acceptRow(x, ww, s) {
      var ids = (v.accept || []).filter(Boolean).slice(0, 4);
      if (!ids.length) return null;
      var hh = (land ? 7 : 7.5) * u * s, gap = 2 * u;
      return { make: function (y) {
        var out = [], boxes = ids.map(function (id) { var sz = env.imageSize ? env.imageSize(id) : null, k = sz ? hh / sz.h : 1; return Math.min(ww / ids.length - gap, sz ? sz.w * k : hh * 1.6); });
        var tot = boxes.reduce(function (a, b) { return a + b; }, 0) + gap * (ids.length - 1), xx = al === 'left' ? x : x + (ww - tot) / 2;
        ids.forEach(function (id, i) { out.push(env.photo({ id: 'accept', name: 'Acceptance logo ' + (i + 1), src: id, x: xx, y: y, w: boxes[i], h: hh, label: 'Acceptance logo' })); xx += boxes[i] + gap; });
        var g = out[0]; g.h = hh; g._group = out; return g;
      }, gap: 1.6 };
    }
    function footItem(x, ww, s) {
      var who = v.payee || v.shop;
      return { make: function (y) { return env.text({ id: 'check', name: 'Check line', text: who ? 'Check that your app shows “' + who + '” before you pay.' : 'Check the name your app shows before you pay.', x: x, y: y, w: ww, font: T.body, weight: 500, size: (land ? 2.9 : 2.8) * u * s, min: 1.5 * u, maxLines: 2, align: al, color: muted, balance: al === 'center' }); }, gap: 0 };
    }
    function scanBadge(x, ww, s) {
      var sz = (land ? 6 : 6.4) * u * s;
      return { make: function (y) {
        var ic = env.svg({ id: 'scan-icon', name: 'Scan icon', markup: scanIcon(T.inkSaver ? '#000000' : acc, T.bg), x: al === 'left' ? x : x + (ww - sz) / 2, y: y, w: sz, h: sz });
        ic.h = sz; return ic;
      }, gap: 1.4 };
    }
    function run(items, y) {
      var out = [];
      items.forEach(function (it) { if (!it) return; y += (it.pre || 0) * u; var l = it.make(y); out = out.concat(l._group || [l]); delete l._group; y += l.h + (it.gap || 0) * u; });
      return { layers: out, h: y };
    }

    var res, s, q, i;
    if (land) {
      /* code on the left at full height, words on the right */
      q = Math.min(h - 2 * M - (T.frame && T.frame !== 'none' ? 2 * u : 0), w * 0.47);
      var qx = M + (T.frame && T.frame !== 'none' ? 2 * u : 0), qy = (h - q) / 2, cx = qx + q + 6 * u, cw = w - cx - M - (T.frame && T.frame !== 'none' ? 2 * u : 0);
      L = L.concat(codeBlock(qx, qy, q));
      var head = v.logo ? 12 * u : 0;
      for (s = 1, i = 0; i < 18; i++) {
        var items = [];
        if (T.orn === 'bunting') items.push({ make: function (y) { var b = env.rect({ id: 'spacer', name: 'Spacer', x: cx, y: y, w: 1, h: 1, fill: { type: 'none' } }); b.h = 0; return b; }, gap: 0 });
        items.push({ make: function (y) { return shopLayer(cx, y, cw - head, s, false); }, gap: 2.2 });
        items = items.concat(stackText(cx, cw, s), [scanBadge(cx, cw, s)], idItems(cx, cw, s), [acceptRow(cx, cw, s), footItem(cx, cw, s)]);
        res = run(items, 0);
        if (res.h <= h - 2 * M - (T.orn === 'bunting' ? 8 * u : 0)) break;
        s *= 0.93;
      }
      var y0 = (T.orn === 'bunting' ? 8 * u : 0) + M + (h - 2 * M - (T.orn === 'bunting' ? 8 * u : 0) - res.h) / 2;
      res.layers.forEach(function (l) { l.y += y0; });
      res.layers = res.layers.filter(function (l) { return l.id !== 'spacer'; });
      if (v.logo) { var lg = logoLayer(cx + cw - 11 * u, y0, 11 * u); if (lg) res.layers.push(lg); }
      L = L.concat(res.layers);
    } else if (sq) {
      /* a sticker: the name on its band, the code big, two short lines */
      var bh = bandH, nameBox = bh ? { y: 0, h: bh } : { y: M - 1 * u, h: 12 * u };
      var nm = shopLayer(M + (v.logo ? 12 * u : 0), nameBox.y, w - 2 * M - (v.logo ? 24 * u : 0), 1, !!bh, nameBox.h);
      L.push(nm);
      if (v.logo) { var lg2 = logoLayer(M, nameBox.y + (nameBox.h - 10 * u) / 2, 10 * u); if (lg2) L.push(lg2); }
      var y1 = nameBox.y + nameBox.h + 2.5 * u;
      var foot = [env.text({ id: 'heading', name: 'Heading', text: (v.head || 'Scan & pay') + ' · any UPI app', x: M, y: 0, w: w - 2 * M, font: T.head, weight: T.hw, italic: !!T.hi, size: 5.6 * u, min: 2.6 * u, maxLines: 1, uppercase: caps, align: 'center', color: ink })];
      if (v.upiId) foot.push(env.text({ id: 'upi-id', name: 'UPI ID', text: v.upiId, x: M, y: 0, w: w - 2 * M, font: T.mono, weight: 700, size: 3.8 * u, min: 2.2 * u, maxLines: 1, align: 'center', color: muted }));
      var fh = foot.reduce(function (a, l) { return a + l.h + 0.8 * u; }, 0);
      q = Math.min(w - 2 * M - 8 * u, h - y1 - fh - M - 2 * u);
      L = L.concat(codeBlock((w - q) / 2, y1, q));
      var yy = y1 + q + 2.4 * u;
      foot.forEach(function (l) { l.y = yy; yy += l.h + 0.8 * u; L.push(l); });
    } else {
      /* portrait: name, heading, the code as large as fits, the ID and the rest */
      var x = M + (T.frame && T.frame !== 'none' ? 3 * u : 0), ww = w - 2 * x, avail = h - top - M - (T.frame && T.frame !== 'none' ? 3 * u : 0) - (T.orn === 'marigold' ? 4 * u : 0);
      var qMax = Math.min(ww * 0.86, avail * 0.62), qMin = Math.min(qMax, ww * 0.6);
      q = qMax; s = 1;
      for (i = 0; i < 24; i++) {
        var it2 = [];
        if (!bandH && T.orn !== 'swiss') it2.push({ make: function (y) { return shopLayer(x, y, ww, s, false); }, gap: 3 });
        else if (T.orn === 'swiss') it2.push({ pre: 8, make: function (y) { return shopLayer(x, y, ww, s, false); }, gap: 3 });
        it2 = it2.concat(stackText(x, ww, s));
        if (T.orn === 'lozenge') it2.push({ make: function (y) { var o = env.svg({ id: 'ornament', name: 'Ornament', markup: ornament('lozenge', 26 * u, 2.6 * u, u, T, C), x: x + (ww - 26 * u) / 2, y: y, w: 26 * u, h: 2.6 * u }); return o; }, gap: 3 });
        it2.push({ make: function (y) { var b = codeBlock(x + (al === 'left' ? 0 : (ww - q) / 2), y, q), g = b[0]; g._group = b; g.h = q; return g; }, gap: 3.4 });
        it2 = it2.concat(idItems(x, ww, s), [acceptRow(x, ww, s), footItem(x, ww, s)]);
        res = run(it2, 0);
        if (res.h <= avail) break;
        /* the words give a little first, then the code down to its floor, then the words again */
        if (s > 0.84) s *= 0.95;
        else if (q > qMin) q = Math.max(qMin, q - (res.h - avail));
        else s *= 0.93;
      }
      var yTop = top + (T.orn === 'marigold' ? 4 * u : 0) + (avail - res.h) / 2 + (T.frame && T.frame !== 'none' ? 1.5 * u : 0);
      res.layers.forEach(function (l) { l.y += yTop; });
      L = L.concat(res.layers);
      if (bandH) {
        var nb = shopLayer(M + (v.logo ? 13 * u : 0), 0, w - 2 * M - (v.logo ? 26 * u : 0), 1, T.band, bandH);
        L.push(nb);
        if (v.logo) { var lg3 = logoLayer(M, (bandH - 10 * u) / 2, 10 * u); if (lg3) L.push(lg3); }
      } else if (v.logo) {
        var lg4 = logoLayer(T.left ? w - M - 12 * u : (w - 12 * u) / 2, Math.max(fi + 1 * u, yTop - 14 * u), 12 * u);
        if (lg4 && lg4.y + lg4.h < yTop + 1) L.push(lg4);
      }
    }
    return L;
  }

  var PAPER = function (id, name, paper) { return Object.assign({}, M.paperSize(paper), { id: id, name: name }); };
  M.register({
    id: 'paycounter',
    name: 'Shop payment display',
    category: 'Business',
    summary: 'Print your own UPI QR counter display: table tents, a poster, a standee or stickers.',
    keywords: ['upi', 'upi qr', 'payment qr', 'shop', 'counter', 'table tent', 'standee', 'kirana', 'scan and pay', 'qr sticker', 'india', 'print', 'cash counter', 'store'],
    sizes: [PAPER('tent-a6', 'A6 tent', 'a5'), PAPER('tent-a5', 'A5 tent', 'a4'), PAPER('a4', 'A4 poster', 'a4'), PAPER('standee', 'Standee 4×6', 'photo-4x6'), PAPER('stickers', '6 stickers', 'a4')],
    inputs: [
      { key: 'shop', label: 'Shop name', type: 'text', required: true, max: 40, placeholder: 'Asha General Store' },
      { key: 'upiId', label: 'UPI ID', type: 'text', max: 80, placeholder: 'yourshop@bank', pattern: UPI_RE, patternHint: 'A UPI ID looks like name@bank: letters, digits, dots or dashes, then @ and your bank’s handle.', worst: 'a.very.long.upi.id.for.a.shop-name.2026@exampleokbank', hint: 'The ID your bank or payment app shows. The code holds exactly this; check it with your own app before printing.' },
      { key: 'payee', label: 'Name on the account', type: 'text', max: 50, placeholder: 'Same as the shop name', hint: 'What payers see in their app before they pay. Leave empty to use the shop name.' },
      { key: 'amount', label: 'Fixed amount (₹)', type: 'number', min: 1, max: 100000, step: 0.01, hint: 'Leave empty so customers type the amount.' },
      { key: 'note', label: 'Payment note', type: 'text', max: 40, placeholder: 'Counter 1' },
      { key: 'head', label: 'Heading', type: 'text', max: 24, placeholder: 'Scan & pay' },
      { key: 'line', label: 'Second line', type: 'text', max: 40, placeholder: 'with any UPI app' },
      { key: 'lang', label: 'Also in', type: 'choice', default: 'none', options: [{ id: 'none', name: 'English only' }].concat(Object.keys(LANG).map(function (k) { return { id: k, name: LANG[k][0] }; })), hint: '“Scan & pay with any UPI app” in a second language, in a font made for its script.' },
      { key: 'localText', label: 'Your own line in any language', type: 'text', max: 60, placeholder: 'यहाँ स्कैन करें', hint: 'Replaces the line above. Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati and Punjabi letters are drawn in a matching font.' },
      { key: 'logo', label: 'Shop logo', type: 'photo' },
      { key: 'accept', label: 'Acceptance logos (from your bank or app)', type: 'photos', max: 4, hint: 'Payment app and UPI logos are trademarks, so none are built in. Add the official ones your bank or payment provider gave you, if their terms allow it.' },
      { key: 'bw', label: 'Black and white', type: 'toggle', default: false, hint: 'Printer-friendly: no colour, no filled areas' }
    ],
    styles: D.map(function (d) { var o = { id: d.id, name: d.name, hint: d.hint }; if (d.group) o.group = d.group; return o; }),
    sample: { values: { shop: 'Asha General Store', upiId: 'yourshop@bank', lang: 'hi' } },
    maxPages: 1,
    build: function (v, env) {
      var T = Object.assign({}, BY[env.style] || D[0]);
      if (v.bw || T.inkSaver) T = bwTheme(T);
      if (v.accent) T.acc = v.accent;
      var W = env.W, H = env.H, mm = env.print.mm, page = env.page('#FFFFFF'), L = [];
      var size = env.size, sid = typeof size === 'string' ? size : size && size.id;
      if (sid === 'tent-a6' || sid === 'tent-a5') {
        /* Two faces, the top one turned so both read the right way up once folded; a dashed fold line between. */
        var fh = H / 2;
        var bottom = face(env, v, T, W, fh, 'land'), topFace = face(env, v, T, W, fh, 'land');
        L = L.concat(env.print.placeIn(topFace, { x: 0, y: 0, w: W, h: fh, rotation: 180 }), env.print.placeIn(bottom, { x: 0, y: fh, w: W, h: fh }));
        L = L.concat(env.print.cutMarks({ folds: [[0, fh, W, fh]], name: 'Fold line', color: T.bg === '#FFFFFF' ? '#8C8C8C' : '#FFFFFF' }));
      } else if (sid === 'stickers') {
        var side = mm(85), cells = env.print.sheet({ x: 0, y: 0, w: W, h: H }, { cols: 2, rows: 3, w: side, h: side, gx: mm(8), gy: mm(8) });
        L = L.concat(env.print.cutMarks({ cells: cells, outlines: cells.map(function (c) { return { x: c.x, y: c.y, w: c.w, h: c.h, radius: c.w * 0.06 }; }), name: 'Cut lines' }));
        cells.forEach(function (c) { L = L.concat(env.print.placeIn(face(env, v, T, c.w, c.h, 'square'), c)); });
      } else {
        L = face(env, v, T, W, H, 'tall');
      }
      page.layers = L;
      return { name: 'Payment display — ' + (v.shop || 'Your shop'), pages: [page] };
    }
  });
  /* For tests: the string a display encodes, and the languages. */
  M.counterPayload = upiLink;
  M.counterLangs = LANG;
})();
