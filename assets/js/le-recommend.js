/* JustEdit studio: suggestions for the design on the page (LE.recommend). Everything runs on this device: no network
   model, no upload, nothing leaves the page. Loads on demand (le-studio-lazy.js "recommend": in idle time, when Elements
   draws its home, or from a text's "Suggestions" action).

   1. Understanding the design, LE.recommend.context(ctx) (every page, not only the one on screen):
      - words: text layers (a headline weighs more than body copy), the names, tags and categories of the elements already
        used (each assetId looked up in its catalogue: withicons, stickers, emoji, illustrations, holiday, cool shapes…), the
        design's name, its template or quick maker, and the bundled stock photos' descriptions;
      - themes (birthday, wedding, sale, fitness, coffee, tech launch, Christmas… THEMES below): cue words in those terms;
      - a style read (minimal, playful, elegant, bold, retro, grainy) from fonts, weights, shapes, icon styles, sets in use,
        colour saturation and the themes;
      - a palette of up to six colours with roles (background, primary, accent, text, light, dark) from fills, text,
        gradients, backgrounds and the photos themselves (a 24 × 24 copy, k-means in OKLab).
   2. Candidates from every Elements category (the built-in libraries, and any category registered through
      LE.elementsCategories with a search()), scored:
        relevance  BM25-style term weights (idf over the candidate pool, saturation, a name match counts double a tag)
                   over the design's words, their synonyms and concept words (assets/data/element-concepts.json) and the
                   themes' words; a holiday item is held back unless the design is about that holiday;
        style      the icon style already used, the same illustration pack or holiday style, and category priors for the
                   style read (an elegant design gets flowers before emoji);
        colour     items that take colours (shapes, one-colour icons, illustrations, stickers) are previewed and added in
                   the design's palette; fixed-colour items score by palette distance and harmony in OKLab (close,
                   analogous, complementary or triadic hues);
        diversity  MMR over the shortlist, at most about a third from one category, never two of the same thing;
      minus anything already on the pages, and anything the person said "Not this" to (localStorage le-rec-hidden).
      Results are cached per design revision (a signature of every page) and computed again in idle time after a change.
   3. Where they show: Elements home "Suggested for this design" (P._elKit / le-studio-elements.js recommendSec), the
      search's no-results state, a category page with no hits, and a page of its own (Elements category "suggested",
      hidden: its See all, and a selected text's "Suggestions" in its toolbar and right-click menu).
   Styles: studio-recommend.css. Tests: tests/recommend.test.js (fixture designs, precision at 10, colour fit, diversity,
   timing). Word vectors were considered and not added: lexical + concept matching reached the precision targets on the
   fixtures, and a vector table for the catalogue vocabulary would cost megabytes for little gain. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  if (LE.recommend && LE.recommend.__v) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function K() { return P._elKit || null; }
  function studio() { return window.LEStudio; }
  function need(id) { return LE.modules && LE.modules.need ? LE.modules.need(id) : Promise.reject(new Error('no loader')); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function idle(fn, t) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: t || 1500 }); else setTimeout(fn, 60); }
  function breath() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function onlineAllowed() { return lsGet('le-online-libs', null) === 'allow'; }

  /* ================================================================ colour (OKLab) */
  function hex6(v) {
    if (typeof v !== 'string') return null;
    var s = v.trim().toLowerCase(), m;
    if ((m = /^#([0-9a-f]{3})$/.exec(s))) return '#' + m[1].split('').map(function (x) { return x + x; }).join('');
    if ((m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(s))) return m[2] === '00' ? null : '#' + m[1];
    if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s))) {
      if (m[4] != null && parseFloat(m[4]) === 0) return null;
      return '#' + [m[1], m[2], m[3]].map(function (x) { var n = clamp(Math.round(+x), 0, 255).toString(16); return n.length < 2 ? '0' + n : n; }).join('');
    }
    return null;
  }
  function toHex(r, g, b) { return '#' + [r, g, b].map(function (x) { var n = clamp(Math.round(x), 0, 255).toString(16); return n.length < 2 ? '0' + n : n; }).join(''); }
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function labRgb(r, g, b) {
    var lr = lin(r), lg = lin(g), lb = lin(b);
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  var LABS = {};
  function lab(hex) {
    var h = hex6(hex);
    if (!h) return null;
    if (LABS[h]) return LABS[h];
    var n = parseInt(h.slice(1), 16);
    return (LABS[h] = labRgb(n >> 16 & 255, n >> 8 & 255, n & 255));
  }
  function chroma(L) { return Math.sqrt(L[1] * L[1] + L[2] * L[2]); }
  function hue(L) { var h = Math.atan2(L[2], L[1]) * 180 / Math.PI; return h < 0 ? h + 360 : h; }
  function dE(a, b) { var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); }
  function hueGap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  /* How well one item colour sits with one palette colour (0–1): close in OKLab, or in a classic hue relation at a similar
     lightness. Neutrals go with most things. */
  function pairFit(x, p) {
    var close = Math.exp(-dE(x, p) / 0.11);
    var cx = chroma(x), cp = chroma(p);
    if (cx < 0.035 || cp < 0.035) return Math.max(close, cx < 0.035 && cp < 0.035 ? 0.62 : cx < 0.035 ? 0.55 : 0.4);
    var g = hueGap(hue(x), hue(p));
    var harm = g <= 22 ? 1 : Math.abs(g - 180) <= 22 ? 0.78 : Math.abs(g - 120) <= 18 ? 0.6 : g <= 40 ? 0.7 : 0.12;
    var light = 1 - Math.min(1, Math.abs(x[0] - p[0]) * 1.6);
    var sat = 1 - Math.min(1, Math.abs(cx - cp) * 3);
    return Math.max(close, harm * (0.55 + 0.25 * light + 0.2 * sat) * 0.9);
  }
  /* An item's colours against the design's palette: each colour's best match (palette colours weighted), averaged with the
     item's own colour weights. 0.5 when either side is unknown. */
  function colourFit(items, palette) {
    var it = (items || []).map(function (x) { return typeof x === 'string' ? { hex: x, w: 1 } : x; }).filter(function (x) { return x && lab(x.hex); });
    var pal = (palette || []).map(function (x) { return typeof x === 'string' ? { hex: x, w: 1 } : x; }).filter(function (x) { return x && lab(x.hex); });
    if (!it.length || !pal.length) return 0.5;
    var pw = pal.reduce(function (m, p) { return Math.max(m, p.w || 1); }, 0) || 1;
    var tot = 0, sum = 0;
    it.slice(0, 5).forEach(function (x) {
      var L = lab(x.hex), best = 0;
      pal.forEach(function (p) { best = Math.max(best, pairFit(L, lab(p.hex)) * (0.75 + 0.25 * (p.w || 1) / pw)); });
      var w = (x.w || 1) * (chroma(L) < 0.035 ? 0.5 : 1);
      sum += best * w; tot += w;
    });
    return tot ? sum / tot : 0.5;
  }
  /* Colours an SVG string names (fill / stroke / stop-color), most frequent first. */
  function svgColours(svg) {
    var n = {}, re = /(?:fill|stroke|stop-color|color)\s*[=:]\s*["']?\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g, m, k = 0;
    svg = String(svg || '');
    while ((m = re.exec(svg)) && k++ < 400) { var h = hex6(m[1]); if (h) n[h] = (n[h] || 0) + 1; }
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 5).map(function (h) { return { hex: h, w: n[h] }; });
  }
  /* k-means in OKLab over the pixels of a small copy: [{ hex, w }] (w = share of the opaque pixels). */
  function kmeans(px, k) {
    if (!px.length) return [];
    var cs = [px[0]];
    while (cs.length < k) {
      var far = null, fd = -1;
      for (var i = 0; i < px.length; i += 3) { var d = Infinity; for (var j = 0; j < cs.length; j++) d = Math.min(d, dE(px[i].L, cs[j].L)); if (d > fd) { fd = d; far = px[i]; } }
      if (!far || fd < 0.02) break;
      cs.push(far);
    }
    var cen = cs.map(function (x) { return x.L.slice(); }), asg = new Array(px.length), cnt = [];
    for (var it = 0; it < 6; it++) {
      var acc = cen.map(function () { return [0, 0, 0, 0, 0, 0]; });
      px.forEach(function (p, pi) {
        var b = 0, bd = Infinity;
        for (var q = 0; q < cen.length; q++) { var dd = dE(p.L, cen[q]); if (dd < bd) { bd = dd; b = q; } }
        asg[pi] = b;
        var a = acc[b]; a[0] += p.L[0]; a[1] += p.L[1]; a[2] += p.L[2]; a[3] += p.r; a[4] += p.g; a[5]++;
        a.b = (a.b || 0) + p.b;
      });
      cnt = acc.map(function (a) { return a[5]; });
      cen = acc.map(function (a, q) { return a[5] ? [a[0] / a[5], a[1] / a[5], a[2] / a[5]] : cen[q]; });
      if (it === 5) return acc.map(function (a) { return a[5] ? { hex: toHex(a[3] / a[5], a[4] / a[5], a.b / a[5]), w: a[5] / px.length } : null; }).filter(Boolean).sort(function (x, y) { return y.w - x.w; });
    }
    return [];
  }
  function pixelsOf(src, size) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return [];
    try { g.drawImage(src, 0, 0, size, size); } catch (e) { return []; }
    var d;
    try { d = g.getImageData(0, 0, size, size).data; } catch (e2) { return []; }
    var px = [];
    for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; px.push({ r: d[i], g: d[i + 1], b: d[i + 2], L: labRgb(d[i], d[i + 1], d[i + 2]) }); }
    return px;
  }
  var PHOTO = {};
  function photoColours(id, canvas) {
    if (PHOTO[id]) return PHOTO[id];
    if (!canvas) return null;
    return (PHOTO[id] = kmeans(pixelsOf(canvas, 24), 4));
  }
  /* The colours of a thumbnail (URL, data URL or <svg> markup), sampled once and kept. */
  var THUMB = {};
  function thumbColours(t) {
    return Promise.resolve(t).then(function (u) {
      if (!u) return [];
      if (typeof u !== 'string') return [];
      if (/^\s*<svg/i.test(u)) return svgColours(u);
      if (THUMB[u]) return THUMB[u];
      return (THUMB[u] = new Promise(function (res) {
        var im = new Image();
        im.decoding = 'async';
        var done = false, t0 = setTimeout(function () { if (!done) { done = true; res([]); } }, 1500);
        im.onload = function () { if (done) return; done = true; clearTimeout(t0); res(kmeans(pixelsOf(im, 16), 3)); };
        im.onerror = function () { if (done) return; done = true; clearTimeout(t0); res([]); };
        im.src = u;
      }));
    }).catch(function () { return []; });
  }

  /* ================================================================ words */
  var STOP = {};
  ('the and for you your with from this that are our was were will can not but all any have has had into out off over under more most very just than then them they their there here what when where which who whom why how its it\'s add text heading subheading body little bit untitled design page copy click tap www com http https get now one two three per day days time best great good big really let lets join come see make made only new free yes we us me my mine yours his her him she he it is be been being do does did done an a of in on at to by as or if so no up down via am pm st nd rd th rsvp dear hello hi www request requests pleasure presence honour honor kindly please welcome every today tomorrow saturday sunday monday tuesday wednesday thursday friday june july august october november december january february march april may september their together').split(' ').forEach(function (w) { STOP[w] = 1; });
  /* Words that name a kind of element or a default layer name: they say nothing about the topic. */
  var GENERIC = {};
  ('rectangle rounded ellipse circle shape line text image photo picture graphic svg layer group frame icon sticker emoji illustration vector element elements copy untitled solid duo stroke fill item thing art drawing scene flat outline').split(' ').forEach(function (w) { GENERIC[w] = 1; });
  function stem(w) {
    var k = K();
    if (k && k.stem) return k.stem(w);
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ches|shes|sses|xes|zes|oes)$/.test(w)) return w.slice(0, -2);
    if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function words(text) {
    return String(text || '').toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9À-ɏ]+/).filter(function (w) { return w.length > 2 && !STOP[w] && !/^\d+$/.test(w) && w.indexOf('{{') < 0; });
  }
  function stems(text) { var o = {}; words(text).forEach(function (w) { o[stem(w)] = 1; }); return o; }
  function nice(w) { return String(w || '').replace(/[-_]+/g, ' '); }

  /* ================================================================ themes: cue words → a theme, its words, its style */
  var THEMES = [
    ['birthday', 'birthday', 'birthday bday cake candle candles turning party celebrate celebration hbd', 'cake balloon gift candle confetti party present', 'playful'],
    ['wedding', 'wedding', 'wedding bride groom marry married marriage engagement engaged nuptial ceremony reception bridal vows mr mrs', 'ring heart flower dove love rose champagne', 'elegant'],
    ['sale', 'sale', 'sale discount off deal deals offer clearance promo percent price save black friday cyber limited shop', 'tag percent cart shopping bag badge price', 'bold'],
    ['fitness', 'fitness', 'gym fitness workout training exercise muscle strength cardio hiit crossfit athlete bootcamp lift lifting', 'dumbbell kettlebell muscle timer stopwatch sneaker heart', 'bold'],
    ['coffee', 'coffee', 'coffee cafe espresso latte cappuccino barista brew roast roastery bean beans mocha americano', 'coffee cup mug bean croissant cake tea', 'minimal'],
    ['food', 'food', 'menu restaurant food dinner lunch breakfast brunch kitchen chef dish recipe pizza burger taco eat tasty delicious bistro', 'fork knife plate pizza burger chef salad', 'playful'],
    ['launch', 'tech launch', 'launch saas app software startup product beta release platform api cloud dashboard feature features signup waitlist ai developer devs', 'rocket laptop phone chart cloud code', 'minimal'],
    ['christmas', 'Christmas', 'christmas xmas santa noel festive merry jingle reindeer sleigh mistletoe yuletide', 'tree gift snowflake star bell ornament snowman', 'playful'],
    ['halloween', 'Halloween', 'halloween spooky pumpkin witch ghost trick treat haunted costume', 'pumpkin ghost bat skull spider moon', 'playful'],
    ['valentine', 'Valentine’s', 'valentine valentines romance romantic sweetheart galentine', 'heart rose ring love', 'elegant'],
    ['travel', 'travel', 'travel trip vacation tour journey adventure explore flight destination getaway passport wanderlust', 'plane suitcase map globe camera palm compass', 'playful'],
    ['kids', 'kids’ party', 'kids kid children child toddler playdate games bounce little ones', 'balloon toy teddy rainbow star dinosaur unicorn', 'playful'],
    ['eco', 'eco', 'eco green sustainable sustainability organic natural recycle recycled planet earth climate zero waste vegan compost', 'leaf plant tree recycle earth sprout', 'minimal'],
    ['music', 'music', 'music concert gig festival band live dj song album playlist', 'music headphones microphone guitar speaker vinyl', 'bold'],
    ['education', 'education', 'school class course learn learning student students teacher study lesson university college workshop', 'book pencil graduation school notebook', 'minimal'],
    ['business', 'business', 'business corporate meeting conference office strategy consulting agency client clients growth quarterly report', 'briefcase chart handshake laptop calendar building', 'minimal'],
    ['beauty', 'beauty', 'beauty salon spa skincare makeup cosmetic cosmetics nail nails hair massage facial glow', 'lipstick mirror flower sparkle leaf', 'elegant'],
    ['realestate', 'real estate', 'house home property estate rent apartment realtor listing bedroom mortgage', 'house key door building', 'minimal'],
    ['pets', 'pets', 'pet pets dog dogs puppy cat cats kitten vet grooming adopt adoption paws', 'paw dog cat bone', 'playful'],
    ['summer', 'summer', 'summer beach sunny pool tropical surf sunshine', 'sun palm wave umbrella sunglasses', 'playful'],
    ['winter', 'winter', 'winter snow cold cozy frost ski snowy', 'snowflake snowman mountain', 'minimal'],
    ['newyear', 'New Year', 'new year eve countdown midnight resolution nye', 'firework champagne clock confetti star', 'bold'],
    ['graduation', 'graduation', 'graduation graduate grad congrats diploma alumni', 'graduation cap diploma star trophy', 'bold'],
    ['baby', 'baby shower', 'baby shower newborn welcome gender reveal', 'baby bottle rattle stroller star moon', 'playful'],
    ['easter', 'Easter', 'easter bunny eggs egg hunt', 'egg rabbit flower chick', 'playful'],
    ['diwali', 'Diwali', 'diwali deepavali rangoli diya', 'lamp candle firework star', 'elegant'],
    ['sports', 'sports', 'football soccer basketball tennis match league tournament score cricket', 'ball trophy medal whistle', 'bold'],
    ['health', 'health', 'health doctor clinic medical hospital dental nurse therapy patient', 'stethoscope heart pill medical', 'minimal'],
    ['finance', 'finance', 'finance money bank invest investment savings budget tax loan', 'money coin wallet chart bank', 'minimal'],
    ['podcast', 'podcast', 'podcast webinar episode stream interview listen', 'microphone headphones video play', 'bold'],
    ['bakery', 'bakery', 'bakery bake baked bread pastry pastries cupcake cookie cookies dessert sweet', 'cake cupcake croissant cookie bread', 'playful'],
    ['nature', 'nature', 'nature garden flower flowers floral botanical bloom blossom plant forest', 'flower leaf tree plant sun', 'elegant'],
    ['fashion', 'fashion', 'fashion style collection boutique wear outfit clothing arrival arrivals', 'shirt dress bag shoe hanger', 'elegant'],
    ['gaming', 'gaming', 'game gaming gamer esports stream twitch level', 'gamepad controller trophy', 'bold']
  ].map(function (t) { return { id: t[0], label: t[1], cues: words(t[2]).map(stem), terms: words(t[3]), style: t[4] }; });
  /* Holiday words: an item that names one of these holidays is held back unless the design is about it. */
  var GATES = {
    christmas: 'christmas xmas santa reindeer snowman sleigh bauble ornament mistletoe elf gingerbread nativity',
    halloween: 'halloween pumpkin witch ghost spooky zombie jack lantern vampire',
    valentine: 'valentine cupid',
    easter: 'easter bunny',
    diwali: 'diwali rangoli diya',
    newyear: 'firework fireworks countdown',
    lunar: 'lunar'
  };
  Object.keys(GATES).forEach(function (k) { GATES[k] = words(GATES[k]).map(stem); });

  /* ================================================================ style read */
  var STYLES = ['minimal', 'playful', 'elegant', 'bold', 'retro', 'grainy'];
  var FONT_STYLE = [
    [/script|hand|vibes|pacifico|dancing|satisfy|allura|parisienne|sacramento|tangerine|cursive|signature|brush|caveat|kalam|amatic|homemade/i, { elegant: 0.8, playful: 0.5 }],
    [/playfair|cormorant|bodoni|didot|garamond|cinzel|lora|marcellus|prata|baskerville|dm serif|italiana|fraunces|serif display|libre caslon|gilda/i, { elegant: 1 }],
    [/bebas|anton|oswald|league gothic|archivo black|impact|bungee|alfa slab|druk|condensed|black ops|teko/i, { bold: 1 }],
    [/mono|space grotesk|jetbrains|ibm plex|courier|inter\b|helvetica|manrope|dm sans|work sans|plus jakarta|outfit|sora|geist|roboto|arial|montserrat|lato|open sans|source sans/i, { minimal: 0.8 }],
    [/fredoka|baloo|comic|chewy|bubblegum|luckiest|gloria|patrick|nunito|quicksand|lilita|boogaloo|sniglet|cherry|bangers|chicle|grandstander|gaegu/i, { playful: 1 }],
    [/monoton|righteous|shrikhand|cooper|abril|vt323|press start|pixel|retro|lobster|limelight|rye|staatliches|bungee shade|special elite|ultra\b/i, { retro: 1 }]
  ];
  /* withicons styles → style families */
  var WI_FAMILY = {
    line: { minimal: 1 }, solid: { minimal: 0.6, bold: 0.5 }, duo: { minimal: 0.7, playful: 0.3 }, blueprint: { minimal: 0.7, retro: 0.3 }, suite: { minimal: 0.8 }, bento: { minimal: 0.6, bold: 0.3 }, dock: { minimal: 0.6 },
    gloss: { playful: 0.8 }, kawaii: { playful: 1 }, sticker: { playful: 1 }, pixel: { retro: 1, playful: 0.4 }, pastel: { playful: 0.8, elegant: 0.3 }, plush: { playful: 1 }, clay: { playful: 0.8, bold: 0.3 },
    engrave: { elegant: 0.8, retro: 0.5 }, sketch: { playful: 0.4, retro: 0.3 }, luxe: { elegant: 1 }, coquette: { elegant: 0.8, playful: 0.4 }, anime: { playful: 0.7 }, gothic: { elegant: 0.5, bold: 0.4 },
    glass: { bold: 0.5, minimal: 0.3 }, liquid: { bold: 0.6 }, chrome: { bold: 0.8, retro: 0.3 }, 'soft-3d': { playful: 0.6, bold: 0.3 }, skeuo: { bold: 0.4, retro: 0.4 }, bauhaus: { retro: 0.8, bold: 0.5 }, brutal: { bold: 1 },
    retro: { retro: 1 }
  };
  var ILL_FAMILY = { peeps: { playful: 0.6, minimal: 0.3 }, doodles: { playful: 0.9 }, illlustrations: { playful: 0.5, minimal: 0.3 }, coolshapes: { bold: 0.5, grainy: 0.4 }, 'flowers-openclipart': { elegant: 0.9 }, 'flowers-original': { elegant: 1 } };
  /* Category priors and what each style adds to them. */
  var PRIOR = { icons: 0.62, illustrations: 0.66, flowers: 0.5, stickers: 0.5, emoji: 0.36, shapes: 0.45, lines: 0.32, '3d': 0.44, waves: 0.4, gradients: 0.38, patterns: 0.36, photos: 0.5, xmas: 0.62, frames: 0.45 };
  var STYLE_CAT = {
    minimal: { icons: 0.25, shapes: 0.2, lines: 0.25, emoji: -0.3, stickers: -0.15, '3d': -0.1, photos: 0.1 },
    playful: { stickers: 0.25, emoji: 0.25, '3d': 0.2, illustrations: 0.15, waves: 0.1 },
    elegant: { flowers: 0.4, illustrations: 0.1, lines: 0.15, photos: 0.1, emoji: -0.35, stickers: -0.2, '3d': -0.2 },
    bold: { stickers: 0.2, '3d': 0.2, shapes: 0.15, gradients: 0.1 },
    retro: { patterns: 0.2, stickers: 0.15, waves: 0.15 },
    grainy: { 'coolshapes-grainy': 0.45, waves: 0.2, gradients: 0.2, 'blurry-blobs': 0.3 }
  };
  var SHAPE_KIN = { rectangle: 'rounded-rectangle', 'rounded-rectangle': 'ellipse', ellipse: 'ring', triangle: 'diamond', star: 'burst', burst: 'star', heart: 'speech-round', blob: 'blob-2', 'blob-2': 'blob-3', 'speech-round': 'cloud', hexagon: 'octagon', diamond: 'hexagon' };

  /* ================================================================ 1. understanding the design */
  function flat(list, out) {
    (list || []).forEach(function (l) { if (!l) return; out.push(l); if (Array.isArray(l.layers)) flat(l.layers, out); if (Array.isArray(l.children)) flat(l.children, out); });
    return out;
  }
  function pagesOf(c) {
    var p = c.S && c.S.project;
    if (!p) return [];
    var cur;
    try { cur = c.doc(); } catch (e) { cur = null; }
    var list = Array.isArray(p.pages) && p.pages.length ? p.pages.slice() : [cur];
    var at = clamp(p.activePage || 0, 0, list.length - 1);
    if (cur) list[at] = cur;
    return list.filter(Boolean).map(function (d, i) { return { d: d, active: i === at }; });
  }
  /* A short signature of everything the suggestions read: same signature, same suggestions. */
  function sig(c) {
    var p = c && c.S && c.S.project;
    if (!p) return '';
    var s = (p.name || '') + '|' + p.activePage + '|';
    pagesOf(c).forEach(function (pg) {
      var d = pg.d, b = d.background || {};
      s += '#' + (d.width || 0) + 'x' + (d.height || 0) + (b.color || '') + (b.colors ? b.colors.join(',') : '');
      flat(d.layers, []).forEach(function (l) {
        s += '~' + l.type + (l.text || '') + (l.assetId || '') + (l.src || '') + (l.shape || '') + (l.color || '') + (l.font || '') + (l.size || '') + (l.weight || '') + (l.visible === false ? 'h' : '') +
          (l.fill ? (l.fill.color || '') + (l.fill.colors ? l.fill.colors.join(',') : '') : '') + (l.stroke ? l.stroke.color || '' : '');
      });
    });
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + ':' + s.length;
  }
  function stockInfo(meta) {
    var name = String((meta && meta.name) || '').replace(/\.[a-z0-9]+$/i, '');
    var S = window.LEStudioStock, it = S && S.item ? S.item('le:' + name.replace(/-full$/, '')) : null;
    if (it) return { text: (it.alt || '') + ' ' + (it.tags || []).join(' ') + ' ' + nice(it.cat), w: 1 };
    if (/^\d|^img|^dsc|^photo|^image|^screenshot|^pxl/i.test(name)) return null;   /* a camera's file name says nothing */
    return { text: nice(name.replace(/\d+/g, ' ')), w: 0.6 };
  }
  function formatOf(w, h) {
    var r = w / (h || 1);
    if (Math.abs(r - 9 / 16) < 0.03) return 'story';
    if (Math.abs(r - 1) < 0.03) return 'square';
    if (Math.abs(r - 16 / 9) < 0.05) return 'wide';
    if (Math.abs(r - 0.7071) < 0.02 || Math.abs(r - 0.7727) < 0.02) return 'print';
    if (Math.abs(r - 0.8) < 0.02) return 'portrait post';
    return r > 1 ? 'landscape' : 'portrait';
  }
  function fontStyle(font, vote) {
    FONT_STYLE.forEach(function (f) { if (f[0].test(font || '')) Object.keys(f[1]).forEach(function (k) { vote(k, f[1][k]); }); });
  }
  /* LE.recommend.context(ctx) → what the design is about, its style and its palette. null for a blank design. */
  function context(c) {
    c = c || studio();
    if (!c || !c.S || !c.S.project || !c.scene) return null;
    var pages = pagesOf(c);
    var T = {}, raw = {}, colours = [], used = { keys: {}, names: {}, sets: {}, wi: {}, iconCats: {}, packs: {}, xmasStyles: {}, shapes: {}, cats: {} };
    var votes = {}, n = { layers: 0, texts: 0, images: 0, masked: 0, shapes: 0, svgs: 0 }, fonts = {}, why = {};
    STYLES.forEach(function (k) { votes[k] = 0; });
    function vote(k, v) { votes[k] = (votes[k] || 0) + v; }
    function term(w, k, from) {
      var s = stem(w);
      if (s.length < 3 || STOP[s] || GENERIC[s]) return;
      T[s] = (T[s] || 0) + k;
      if (!raw[s] || from === 'text') raw[s] = w;
      if (from) why[s] = why[s] || from;
    }
    function text(t, k, from) { words(t).forEach(function (w) { term(w, k, from); }); }
    function colour(v, w, role) { var h = hex6(v); if (h) colours.push({ hex: h, w: w, role: role || '' }); }
    pages.forEach(function (pg) {
      var d = pg.d, pw = pg.active ? 1 : 0.6;
      var area = Math.max(1, (d.width || 1080) * (d.height || 1080));
      var b = d.background || {};
      if (b.color) colour(b.color, 1.4 * pw, 'background');
      (b.colors || []).forEach(function (x) { colour(x, 0.6 * pw, 'background'); });
      if (b.type === 'image' && b.src && c.S.mem && c.S.mem[b.src]) (photoColours(b.src, c.S.mem[b.src].canvas) || []).forEach(function (x) { colour(x.hex, x.w * 1.2 * pw, 'photo'); });
      var ls = flat(d.layers, []).filter(function (l) { return l.type !== 'group' && l.type !== 'adjust' && !l.redact && l.visible !== false; });
      var maxSize = ls.reduce(function (m, l) { return l.type === 'text' ? Math.max(m, l.size || 0) : m; }, 0) || 1;
      ls.forEach(function (l) {
        n.layers++;
        var a = clamp(Math.abs((l.w || 0) * (l.h || 0)) / area, 0.004, 1);
        if (l.type === 'text') {
          n.texts++;
          var rel = (l.size || 0) / maxSize, k = (rel >= 0.75 ? 3 : rel >= 0.45 ? 1.7 : 1) * pw;
          text(l.text, k, 'text');
          colour(l.color, (0.25 + Math.min(0.5, a)) * pw, 'text');
          if (l.fill && l.fill.colors) l.fill.colors.forEach(function (x) { colour(x, 0.3 * pw, 'text'); });
          if (l.font) { fonts[l.font] = (fonts[l.font] || 0) + k; fontStyle(l.font, function (s, v) { vote(s, v * Math.min(2, k)); }); }
          if ((l.weight || 400) >= 800) vote('bold', 0.6 * Math.min(2, k));
          var letters = String(l.text || '').replace(/[^A-Za-z]/g, '');
          if (letters.length > 3 && letters === letters.toUpperCase() && rel >= 0.45) vote('bold', 0.4);
        } else if (l.type === 'image') {
          n.images++;
          if (l.mask && l.mask !== 'none') n.masked++;
          var m = (c.S.mem && c.S.mem[l.src]) || null, meta = (m && m.meta) || (c.S.project.assets || {})[l.src];
          var si = stockInfo(meta);
          if (si) text(si.text, si.w * pw, 'photo');
          if (m && m.canvas) (photoColours(l.src, m.canvas) || []).forEach(function (x) { colour(x.hex, x.w * (0.4 + a) * 1.5 * pw, 'photo'); });
          if (/^3d-/.test((meta && meta.name) || '')) { vote('playful', 0.4); vote('bold', 0.3); }
        } else if (l.type === 'shape') {
          n.shapes++;
          if (l.shape) { used.shapes[l.shape] = (used.shapes[l.shape] || 0) + 1; used.keys['shape:' + l.shape] = 1; }
          if (l.fill && l.fill.type === 'solid') colour(l.fill.color, (0.15 + a * 1.6) * pw, 'fill');
          else if (l.fill && l.fill.colors) l.fill.colors.forEach(function (x) { colour(x, (0.1 + a) * pw, 'fill'); });
          if (l.stroke && l.stroke.color && (!l.fill || l.fill.type === 'none')) colour(l.stroke.color, 0.2 * pw, 'fill');
          if (/blob/.test(l.shape || '')) vote('playful', 0.4);
          else if (/star|burst/.test(l.shape || '')) { vote('bold', 0.3); vote('playful', 0.2); }
          else if (/rect|line/.test(l.shape || '')) vote('minimal', 0.15);
          if (l.grain || l.noise) vote('grainy', 0.8);
          if (l.pattern || (l.fill && l.fill.type === 'pattern')) vote('retro', 0.2);
        } else if (l.type === 'svg') {
          n.svgs++;
          var id = String(l.assetId || ''), set = id.split(':')[0];
          used.sets[set] = (used.sets[set] || 0) + 1;
          if (l.color) colour(l.color, (0.15 + a) * pw, 'fill');
          if (l.gen) { vote(l.gen.type === 'blurblobs' ? 'grainy' : 'playful', 0.4); (l.gen.colors || []).forEach(function (x) { colour(x, 0.25 * pw, 'fill'); }); }
          var w = /^withicons:([\w-]+)\/([\w-]+)$/.exec(id);
          if (w) {
            used.keys['svg:' + id] = 1; used.names[w[2]] = 1; used.wi[w[1]] = (used.wi[w[1]] || 0) + 1;
            text(nice(w[2]), 1.3 * pw, 'element');
            var ct = LE.assets && LE.assets.withiconsCategory ? LE.assets.withiconsCategory(w[2]) : '';
            if (ct) { used.iconCats[ct] = (used.iconCats[ct] || 0) + 1; text(nice(ct), 0.3 * pw, 'element'); }
            Object.keys(WI_FAMILY[w[1]] || {}).forEach(function (s) { vote(s, WI_FAMILY[w[1]][s] * 0.9); });
            used.cats.icons = 1;
          } else if (/^(lucide|phosphor|emoji|stickers)$/.test(set)) {
            used.keys['svg:' + id] = 1;
            var nm = id.slice(set.length + 1);
            used.names[nm] = 1;
            text(nice(nm), (set === 'stickers' ? 0.7 : 1.1) * pw, 'element');
            used.cats[set === 'emoji' ? 'emoji' : set === 'stickers' ? 'stickers' : 'icons'] = 1;
            if (set === 'emoji') vote('playful', 0.6); else if (set === 'stickers') { vote('playful', 0.4); vote('bold', 0.2); } else vote('minimal', 0.3);
          } else if (set === 'illus') {
            var iid = id.slice(6), x = LE.illus && LE.illus.item ? LE.illus.item(iid) : null;
            used.keys['illus:' + iid] = 1;
            used.cats[x && x.group === 'flowers' ? 'flowers' : 'illustrations'] = 1;
            if (x) {
              used.names[String(x.title || '').toLowerCase()] = 1;
              used.packs[x.pack] = (used.packs[x.pack] || 0) + 1;
              text(x.title, 1.3 * pw, 'element');
              (x.tags || []).slice(0, 8).forEach(function (t) { term(t, 0.35 * pw, 'element'); });
              Object.keys(ILL_FAMILY[x.pack] || {}).forEach(function (s) { vote(s, ILL_FAMILY[x.pack][s]); });
              Object.keys(x.roles || {}).forEach(function (r) { colour(x.roles[r], (r === 'primary' ? 0.3 : 0.12) * pw, 'fill'); });
            } else text(l.name, 0.8 * pw, 'element');
          } else if (set === 'xmas') {
            var X = window.LEStudioXmas, xi = X && X.item ? X.item(id.slice(5)) : null;
            used.keys['xmas:' + id.slice(5)] = 1; used.cats.xmas = 1;
            term('christmas', 1.2 * pw, 'element');
            if (xi) { used.xmasStyles[xi.style] = (used.xmasStyles[xi.style] || 0) + 1; text(xi.name, 1 * pw, 'element'); }
          } else if (set === 'cshape') {
            used.keys['reg:' + id] = 1;
            var grainy = /grain|noise/.test(String(l.name || '') + id);
            vote(grainy ? 'grainy' : 'bold', grainy ? 1.2 : 0.5);
            used.cats[grainy ? 'coolshapes-grainy' : 'coolshapes-solid'] = 1;
          } else if (set === 'blob') { used.keys['reg:' + id] = 1; vote('grainy', 0.5); vote('playful', 0.3); used.cats['blurry-blobs'] = 1; }
          else {
            if (id) used.keys['reg:' + id] = 1;
            if (l.name && !/^(svg|graphic|layer)\b/i.test(l.name)) text(l.name, 0.6 * pw, 'element');
          }
        } else if (l.type === 'path') vote('playful', 0.2);
      });
    });
    if (!n.layers) return null;
    /* The design's own name, its template and its maker */
    var p = c.S.project, meta = p.meta || {};
    /* (a name that is only the size it was started from says nothing: "Instagram post", "A4 poster") */
    if (p.name && !/^(untitled|photo design|my design|design|instagram|facebook|youtube|tiktok|linkedin|pinterest|twitter|x post|whatsapp|a[3-6]|us letter|letter|poster|flyer|story|presentation|business card|logo|banner|thumbnail|custom|square|portrait|landscape)\b/i.test(p.name)) text(p.name, 1.6, 'name');
    var tpl = meta.template || (meta.studio && meta.studio.template);
    if (typeof tpl === 'string') text(nice(tpl), 1.2, 'name');
    var d0 = pages.filter(function (x) { return x.active; })[0] || pages[0];
    var mk = d0 && d0.d && d0.d.maker && (d0.d.maker.id || d0.d.maker.kind || d0.d.maker.type);
    if (typeof mk === 'string') text(nice(mk), 1.6, 'name');
    /* Themes */
    var themes = [];
    THEMES.forEach(function (th) {
      var s = 0;
      th.cues.forEach(function (cu) { if (T[cu]) s += T[cu]; });
      if (s >= 1) themes.push({ id: th.id, label: th.label, score: s, terms: th.terms, style: th.style });
    });
    themes.sort(function (a, b) { return b.score - a.score; });
    var top = themes.length ? themes[0].score : 0;
    themes = themes.filter(function (t) { return t.score >= top * 0.4; }).slice(0, 3);
    themes.forEach(function (t) { t.conf = clamp(t.score / Math.max(3, top), 0.3, 1); vote(t.style, 0.9 * t.conf); });
    if (used.packs.coolshapes) vote('grainy', 0.2);
    /* Palette */
    var palette = buildPalette(colours);
    var chromaAvg = palette.length ? palette.reduce(function (m, x) { return m + chroma(lab(x.hex)) * x.w; }, 0) / palette.reduce(function (m, x) { return m + x.w; }, 0) : 0;
    if (palette.length) { if (chromaAvg > 0.13) { vote('bold', 0.5); vote('playful', 0.4); } else if (chromaAvg < 0.05) { vote('minimal', 0.6); vote('elegant', 0.3); } }
    var vs = STYLES.reduce(function (m, k) { return m + Math.max(0, votes[k]); }, 0) || 1;
    var style = {};
    STYLES.forEach(function (k) { style[k] = Math.round(Math.max(0, votes[k]) / vs * 100) / 100; });
    var styleTop = STYLES.slice().sort(function (a, b) { return style[b] - style[a]; })[0];
    if (!style[styleTop]) styleTop = 'minimal';
    var max = Object.keys(T).reduce(function (m, k) { return Math.max(m, T[k]); }, 0) || 1;
    var terms = Object.keys(T).map(function (k) { return { w: k, raw: raw[k] || k, k: Math.round(T[k] / max * 1000) / 1000, from: why[k] || '' }; }).sort(function (a, b) { return b.k - a.k; }).slice(0, 16);
    var iconStyle = Object.keys(used.wi).sort(function (a, b) { return used.wi[b] - used.wi[a]; })[0] || null;
    var pack = Object.keys(used.packs).sort(function (a, b) { return used.packs[b] - used.packs[a]; })[0] || null;
    var xs = Object.keys(used.xmasStyles).sort(function (a, b) { return used.xmasStyles[b] - used.xmasStyles[a]; })[0] || null;
    return {
      rev: sig(c), terms: terms, themes: themes, style: style, styleTop: styleTop, palette: palette, fonts: Object.keys(fonts),
      used: used, iconStyle: iconStyle, pack: pack, xmasStyle: xs, counts: n, pages: pages.length,
      format: d0 && d0.d ? formatOf(d0.d.width || 1080, d0.d.height || 1080) : '', festive: themes.some(function (t) { return t.id === 'christmas' || t.id === 'winter'; }) || !!used.cats.xmas
    };
  }
  /* Colours that are within a just-noticeable step are one; heaviest first; roles from where they were found. */
  function buildPalette(list) {
    var groups = [];
    list.forEach(function (x) {
      var L = lab(x.hex);
      if (!L) return;
      var g = null;
      for (var i = 0; i < groups.length; i++) if (dE(groups[i].L, L) < 0.055) { g = groups[i]; break; }
      if (!g) { g = { L: L, hex: x.hex, w: 0, best: 0, roles: {} }; groups.push(g); }
      g.w += x.w;
      g.roles[x.role] = (g.roles[x.role] || 0) + x.w;
      if (x.w > g.best) { g.best = x.w; g.hex = x.hex; g.L = L; }
    });
    groups.sort(function (a, b) { return b.w - a.w; });
    var out = [], taken = {};
    function take(g, role) { if (!g || taken[g.hex]) return; taken[g.hex] = 1; out.push({ hex: g.hex, role: role, w: Math.round(g.w * 100) / 100 }); }
    take(groups.filter(function (g) { return g.roles.background; }).sort(function (a, b) { return b.roles.background - a.roles.background; })[0], 'background');
    var vivid = groups.filter(function (g) { return chroma(g.L) >= 0.05 && !taken[g.hex]; });
    take(vivid[0], 'primary');
    if (vivid[0]) take(vivid.filter(function (g) { return g !== vivid[0] && (hueGap(hue(g.L), hue(vivid[0].L)) > 30 || dE(g.L, vivid[0].L) > 0.15); })[0], 'accent');
    take(groups.filter(function (g) { return g.roles.text && !taken[g.hex]; }).sort(function (a, b) { return b.roles.text - a.roles.text; })[0], 'text');
    take(groups.filter(function (g) { return g.L[0] > 0.9 && !taken[g.hex]; })[0], 'light');
    take(groups.filter(function (g) { return g.L[0] < 0.3 && !taken[g.hex]; })[0], 'dark');
    groups.forEach(function (g) { if (out.length < 6) take(g, chroma(g.L) >= 0.05 ? 'accent' : g.L[0] > 0.6 ? 'light' : 'dark'); });
    return out.slice(0, 6);
  }
  /* The photos' colours are read from their pixels: done once per photo, in idle time when it is not ready yet. */
  function contextAsync(c) {
    c = c || studio();
    if (!c || !c.S || !c.S.project) return Promise.resolve(null);
    return Promise.resolve(context(c));
  }
  function role(ctx, r) { var x = (ctx.palette || []).filter(function (p) { return p.role === r; })[0]; return x ? x.hex : null; }
  /* The colour a one-colour item takes: the design's main colour, unless it would vanish on the background. */
  function inkFor(ctx) {
    if (!ctx || !ctx.palette.length) return null;
    var bg = lab(role(ctx, 'background') || '#ffffff');
    var pick = ['primary', 'accent', 'text', 'dark'].map(function (r) { return role(ctx, r); }).filter(Boolean);
    for (var i = 0; i < pick.length; i++) if (dE(lab(pick[i]), bg) > 0.2) return pick[i];
    return pick[0] || null;
  }
  function illusMap(ctx) {
    var pr = role(ctx, 'primary') || inkFor(ctx), ac = role(ctx, 'accent'), ink = role(ctx, 'text') || role(ctx, 'dark');
    var m = {};
    if (pr) m.primary = pr;
    if (ac) m.accent = ac;
    if (ink && lab(ink)[0] < 0.45) m.ink = ink;
    return m;
  }

  /* ================================================================ 2. the query */
  function buildQuery(ctx, extra, KC) {
    KC = KC || { syn: {}, con: {} };
    var SYN = (K() && K().SYN) || {};
    var Q = {}, list = [];
    function add(w, k, via, raw) {
      w = String(w || '').toLowerCase().trim();
      if (!w || w.indexOf(' ') >= 0) return;
      var s = stem(w);
      if (s.length < 3 || STOP[s] || GENERIC[s]) return;
      if (!Q[s]) { Q[s] = { w: s, raw: raw || w, k: k, via: via }; list.push(Q[s]); }
      else if (Q[s].k < k) { Q[s].k = k; Q[s].via = via; if (raw) Q[s].raw = raw; }
    }
    var base = [];
    words(extra || '').forEach(function (w) { add(w, 1.25, 'asked', w); base.push({ w: stem(w), raw: w, k: 1.25 }); });
    if (ctx) ctx.terms.forEach(function (t) { var k = t.k * (extra ? 0.6 : 1); add(t.raw, k, t.from === 'text' || t.from === 'name' ? 'text' : 'element', t.raw); base.push({ w: t.w, raw: t.raw, k: k }); });
    base.slice(0, 8).forEach(function (t) {
      var r = t.raw;
      if (SYN[r] && SYN[r] !== r) add(SYN[r], t.k * 0.85, 'syn:' + r);
      (KC.syn[r] || KC.syn[t.w] || []).slice(0, 3).forEach(function (x) { add(x, t.k * 0.75, 'syn:' + r); });
      (KC.con[r] || KC.con[t.w] || KC.con[SYN[r]] || []).slice(0, 6).forEach(function (x) { add(x, t.k * 0.5, 'concept:' + r); });
    });
    if (ctx) ctx.themes.forEach(function (th) { th.terms.forEach(function (x) { add(x, 0.55 * th.conf * (extra ? 0.6 : 1), 'theme:' + th.id); }); });
    list.sort(function (a, b) { return b.k - a.k; });
    return list.slice(0, 22);
  }

  /* ================================================================ 2. candidates */
  function Pool() { this.by = {}; this.list = []; this.df = {}; }
  Pool.prototype.add = function (c, t, rank, lim) {
    var x = this.by[c.key];
    if (!x) {
      x = this.by[c.key] = c;
      x.nameS = stems(c.name);
      x.tagS = stems((c.tags || '') + ' ' + (c.catWords || ''));
      x.len = Object.keys(x.tagS).length + Object.keys(x.nameS).length;
      x.hits = {};
      this.list.push(x);
    }
    if (t) {
      var ev = 1 - Math.min(rank || 0, lim || 20) / ((lim || 20) + 2);
      if (!x.hits[t.w] || x.hits[t.w] < ev) x.hits[t.w] = ev;
    }
    return x;
  };
  var COVERED = { icons: 1, stickers: 1, emoji: 1, illustrations: 1, flowers: 1, xmas: 1, '3d': 1, shapes: 1, lines: 1, waves: 1, gradients: 1, patterns: 1, suggested: 1, charts: 1, tables: 1, grids: 1, qr: 1, frames: 1 };
  function isOnlineCat(ct) { return !!(ct && (ct.online || ct.id === 'vectors' || /^maps?$/.test(ct.id))); }
  function catOk(id, opts, hid) { return (!opts.cat || opts.cat === id) && !hid.cats[id]; }
  function wiColourful(style) {
    try { var s = (LE.assets.iconStyles() || []).filter(function (x) { return x.id === style; })[0]; return !!(s && s.colorful); } catch (e) { return false; }
  }
  function label(id) { var k = K(); return k && k.labelOf ? k.labelOf(id) : nice(id); }
  function gather(c, ctx, Q, opts, hid) {
    var pool = new Pool(), kit = K();
    var top = Q.slice(0, 14), few = Q.slice(0, 8), fewer = Q.slice(0, 5);
    var jobs = [];
    var A = LE.assets;
    function step(f) { jobs.push(function () { return Promise.resolve().then(f).catch(function () {}); }); }
    /* Icons, in the style already on the page (else the one picked last) */
    var style = (ctx && ctx.iconStyle) || (kit && kit.wiStyle ? kit.wiStyle(c) : 'line');
    var colourful = wiColourful(style);
    if (catOk('icons', opts, hid) && A) step(function () {
      return A.load('withicons').then(function () {
        top.forEach(function (t) {
          (A.search(t.raw, { set: 'withicons', style: style, limit: 14 }) || []).forEach(function (r, i) {
            pool.add({ key: 'svg:' + r.id, cat: 'icons', src: 'withicons', sub: style, kind: 'svg', id: r.id, name: label(r.name), tags: String(r.tags || ''), catWords: nice(A.withiconsCategory ? A.withiconsCategory(r.name) : ''), recolour: colourful ? null : 'mono', styleHit: ctx && ctx.iconStyle === style ? 'icon' : null }, t, i, 14);
          });
        });
        /* the neighbours of the icons already used (their category) */
        if (ctx) Object.keys(ctx.used.iconCats).slice(0, 2).forEach(function (ct) {
          (A.withiconsNames ? A.withiconsNames(ct) : []).slice(0, 18).forEach(function (nm) {
            var id = 'withicons:' + style + '/' + nm;
            pool.add({ key: 'svg:' + id, cat: 'icons', src: 'withicons', sub: style, kind: 'svg', id: id, name: label(nm), tags: '', catWords: nice(ct), recolour: colourful ? null : 'mono', styleHit: ctx.iconStyle === style ? 'icon' : null, kin: 0.35 });
          });
        });
      });
    });
    if (catOk('stickers', opts, hid) && A) step(function () {
      return A.load('stickers').then(function () {
        few.forEach(function (t) {
          (A.search(t.raw, { set: 'stickers', limit: 8 }) || []).forEach(function (r, i) {
            pool.add({ key: 'svg:' + r.id, cat: 'stickers', src: 'stickers', kind: 'svg', id: r.id, name: label(r.name), tags: String(r.tags || ''), recolour: 'sticker', colours: function () { try { return svgColours(A.svg(r.id)); } catch (e) { return []; } } }, t, i, 8);
          });
        });
      });
    });
    var emojiOn = A && ((ctx && (ctx.used.cats.emoji || ctx.style.playful >= 0.3)) || opts.cat === 'emoji' || (A.words && A.words('emoji').length));
    if (emojiOn && catOk('emoji', opts, hid)) step(function () {
      return A.load('emoji').then(function () {
        fewer.forEach(function (t) {
          (A.search(t.raw, { set: 'emoji', limit: 6 }) || []).forEach(function (r, i) {
            pool.add({ key: 'svg:' + r.id, cat: 'emoji', src: 'emoji', kind: 'svg', id: r.id, name: label(r.name), tags: String(r.tags || ''), colours: function () { try { return svgColours(A.svg(r.id)); } catch (e) { return []; } } }, t, i, 6);
          });
        });
      });
    });
    /* Graphics and flowers (le-illustrations.js): they take the design's colours */
    if ((catOk('illustrations', opts, hid) || catOk('flowers', opts, hid)) && kit) step(function () {
      return kit.illusReady().then(function () {
        /* loaded: true searches only what is already in memory, so a recommendation never fetches the lazy packs (CocoMaterial and friends load when someone opens or searches them) */
        var asks = few.map(function (t) { return LE.illus.list({ q: t.raw, loaded: true }).then(function (l) { return { t: t, l: (l || []).slice(0, 10) }; }, function () { return { t: t, l: [] }; }); });
        if (ctx && ctx.pack) asks.push(LE.illus.list({ pack: ctx.pack, limit: 12 }).then(function (l) { return { t: null, l: l || [], pack: true }; }, function () { return { t: null, l: [] }; }));
        return Promise.all(asks).then(function (rs) {
          rs.forEach(function (r) {
            r.l.forEach(function (x, i) {
              var cat = x.group === 'flowers' ? 'flowers' : 'illustrations';
              if (!catOk(cat, opts, hid)) return;
              var it = kit.illusTile(x);
              pool.add({ key: 'illus:' + x.id, cat: cat, src: 'illus', sub: x.pack, kind: 'illus', id: x.id, name: x.title, tags: (x.tags || []).join(' '), recolour: 'illus', item: it, thumb: it.thumb,
                colours: function () { return Object.keys(x.roles || {}).filter(function (k) { return k !== 'skin'; }).map(function (k) { return { hex: x.roles[k], w: k === 'primary' ? 3 : 1 }; }); },
                styleHit: ctx && ctx.pack && x.pack === ctx.pack ? 'pack' : null, family: ILL_FAMILY[x.pack] || null, kin: r.pack ? 0.3 : 0 }, r.t, i, 10);
            });
          });
        });
      });
    });
    /* The holiday collection: only for a holiday design */
    if (ctx && ctx.festive && catOk('xmas', opts, hid)) step(function () {
      return need('xmas').then(function () { return window.LEStudioXmas.index(); }).then(function (ix) {
        ix.items.forEach(function (it, i) {
          var nm = stems(it.name + ' ' + it.tags + ' ' + it.cat), hit = null;
          few.forEach(function (t) { if (nm[t.w] && (!hit || t.k > hit.k)) hit = t; });
          if (!hit && !(ctx.xmasStyle && it.style === ctx.xmasStyle && it.top)) return;
          pool.add({ key: 'xmas:' + it.id, cat: 'xmas', src: 'xmas', sub: it.style, kind: 'xmas', id: it.id, name: it.name, tags: it.tags + ' ' + it.cat, styleHit: ctx.xmasStyle && it.style === ctx.xmasStyle ? 'xmas' : null, kin: it.top ? 0.2 : 0 }, hit, hit ? 0 : 10, 12);
        });
      });
    });
    /* Shapes and lines: matching words, the next of kin of what is there, a backing for the words */
    if (catOk('shapes', opts, hid) || catOk('lines', opts, hid)) step(function () {
      var tags = (kit && kit.SHAPE_TAGS) || {};
      var list = c.shapeList ? c.shapeList() : [];
      list.forEach(function (sp) {
        var open = c.isOpenShape(sp.id) || /arrow/.test(sp.id), cat = open ? 'lines' : 'shapes';
        if (!catOk(cat, opts, hid) || /^arrow-line$/.test(sp.id)) return;
        var nm = stems(sp.name + ' ' + nice(sp.id) + ' ' + (tags[sp.id] || '') + ' ' + (sp.keywords || ''));
        var hit = null;
        top.forEach(function (t) { if (nm[t.w] && (!hit || t.k > hit.k)) hit = t; });
        var kin = 0;
        if (ctx) {
          Object.keys(ctx.used.shapes).forEach(function (u) { if (SHAPE_KIN[u] === sp.id) kin = 0.6; });
          if (ctx.counts.texts && /^(rounded-rectangle|burst|speech-round)$/.test(sp.id)) kin = Math.max(kin, 0.4);
          if (ctx.counts.texts > 1 && /^(line|dashed-line)$/.test(sp.id)) kin = Math.max(kin, 0.45);
        }
        if (!hit && !kin) return;
        pool.add({ key: 'shape:' + sp.id, cat: cat, src: 'shapes', kind: 'shape', id: sp.id, name: sp.name, tags: tags[sp.id] || '', recolour: 'shape', kin: kin }, hit, 0, 4);
      });
    });
    /* Photos without a frame: a frame or two (added to the first such photo) */
    if (ctx && ctx.counts.images > ctx.counts.masked && catOk('frames', opts, hid)) step(function () {
      [['ellipse', 'Circle frame'], ['blob', 'Blob frame'], ['heart', 'Heart frame']].forEach(function (m, i) {
        var it = { kind: 'frame', id: 'frame-' + m[0], mask: m[0], name: m[1], insert: function (cc) {
          var ph = cc.scene.layers().filter(function (l) { return l.type === 'image' && (!l.mask || l.mask === 'none') && !l.locked; })[0];
          if (ph) cc.scene.select([ph.id]);
          return cc.applyMask(m[0]);
        } };
        pool.add({ key: 'frame:frame-' + m[0], cat: 'frames', src: 'frames', kind: 'frame', id: it.id, name: m[1], tags: 'frame photo mask', item: it, recolour: null, kin: 0.5 - i * 0.05 }, null, i, 3);
      });
    });
    /* 3D, waves, gradients and patterns: their own searches (3D's pictures, colours read from the thumbnails) */
    if (kit && catOk('3d', opts, hid) && kit.threedItems) step(function () {
      return Promise.all(fewer.map(function (t) { return kit.threedItems(c, t.raw, 5).then(function (l) { return { t: t, l: l }; }, function () { return { t: t, l: [] }; }); })).then(function (rs) {
        rs.forEach(function (r) { r.l.forEach(function (it, i) { pool.add({ key: '3d:' + it.id, cat: '3d', src: '3d', kind: '3d', id: it.id, name: it.name, tags: it.tags, item: it, thumb: it.thumb }, r.t, i, 5); }); });
      });
    });
    if (kit && catOk('waves', opts, hid) && kit.genSearch) step(function () {
      return Promise.all(fewer.map(function (t) { return kit.genSearch(c, t.raw, 3).then(function (l) { return { t: t, l: l }; }, function () { return { t: t, l: [] }; }); })).then(function (rs) {
        rs.forEach(function (r) { r.l.forEach(function (it, i) { pool.add({ key: 'gen:' + it.id, cat: 'waves', src: 'gen', kind: 'gen', id: it.id, name: it.name, tags: it.tags, item: it, thumb: it.thumb }, r.t, i, 3); }); });
      });
    });
    if (kit && catOk('gradients', opts, hid) && kit.previewItems && kit.catById) step(function () {
      var gc = kit.catById('gradients');
      if (!gc || !ctx || !ctx.palette.length) return;
      return kit.previewItems(c, gc, 8).then(function (l) {
        (l || []).forEach(function (it, i) { if (it && it.id && !it.glyph) pool.add({ key: (it.kind || 'reg') + ':' + it.id, cat: 'gradients', src: 'gradients', kind: it.kind || 'reg', id: it.id, name: it.name || 'Gradient', tags: 'gradient blend ' + (it.tags || ''), item: it, thumb: it.thumb, kin: 0.15 - i * 0.01 }, null, i, 8); });
      });
    });
    if (kit && catOk('patterns', opts, hid) && kit.patternItems) step(function () {
      return Promise.all(fewer.map(function (t) { return kit.patternItems(c, t.raw, 3).then(function (l) { return { t: t, l: l }; }, function () { return { t: t, l: [] }; }); })).then(function (rs) {
        rs.forEach(function (r) { r.l.forEach(function (it, i) { pool.add({ key: 'pat:' + it.id, cat: 'patterns', src: 'patterns', kind: 'pat', id: it.id, name: it.name, tags: it.tags, item: it, thumb: it.thumb }, r.t, i, 3); }); });
      });
    });
    /* Every other category with a search (Photos, Noise and Solid shapes, Blurry blobs, and whatever is registered later).
       Online sources only when the person allowed them and asked (a typed search), never by themselves. */
    if (kit) (kit.cats() || []).forEach(function (ct) {
      if (!ct || typeof ct.search !== 'function' || COVERED[ct.id] || !catOk(ct.id, opts, hid)) return;
      if (isOnlineCat(ct) && !(opts.explicit && onlineAllowed())) return;
      step(function () {
        var asks = Q.slice(0, ct.id === 'photos' ? 4 : 3).map(function (t) {
          return Promise.resolve().then(function () { return ct.search(t.raw, 6); }).then(function (l) { return { t: t, l: l || [] }; }, function () { return { t: t, l: [] }; });
        });
        return Promise.all(asks).then(function (rs) {
          rs.forEach(function (r) {
            r.l.forEach(function (x, i) {
              if (!x || !x.id) return;
              var it = { kind: 'reg', id: String(x.id), name: x.name, thumb: x.thumb, insert: x.insert };
              pool.add({ key: 'reg:' + x.id, cat: ct.id, catTitle: ct.title, src: ct.id, kind: 'reg', id: String(x.id), name: x.name || ct.title, tags: x.tags || '', item: it, thumb: x.thumb,
                family: /grainy/.test(ct.id) ? { grainy: 1 } : null }, r.t, i, 6);
            });
          });
        });
      });
    });
    /* Categories that still offer recommend(signals, n) (the older contract) */
    if (kit && ctx) (kit.cats() || []).forEach(function (ct) {
      if (!ct || typeof ct.recommend !== 'function' || !catOk(ct.id, opts, hid) || isOnlineCat(ct)) return;
      step(function () {
        var s = Object.assign({}, kit.signals ? kit.signals(c) || {} : {}, { words: ctx.terms.reduce(function (o, t) { o[t.w] = t.k; return o; }, {}), colors: ctx.palette.map(function (x) { return x.hex; }), iconStyle: ctx.iconStyle });
        return Promise.resolve(ct.recommend(s, 3)).then(function (l) {
          (l || []).forEach(function (x, i) { if (x && x.id) pool.add({ key: 'reg:' + x.id, cat: ct.id, catTitle: ct.title, src: ct.id, kind: 'reg', id: String(x.id), name: x.name || ct.title, tags: x.tags || '', item: { kind: 'reg', id: String(x.id), name: x.name, thumb: x.thumb, insert: x.insert }, thumb: x.thumb, kin: 0.5 - i * 0.05 }, null, i, 3); });
        });
      });
    });
    /* One source at a time, with a breath between: the page never stalls while this runs */
    var i = 0;
    function next() { if (i >= jobs.length) return Promise.resolve(pool); var f = jobs[i++]; return f().then(breath).then(next); }
    return next();
  }

  /* ================================================================ 2. scoring */
  var K1 = 1.2, B = 0.4;
  function score(pool, Q, ctx, opts) {
    var list = pool.list, N = list.length || 1;
    var df = {};
    Q.forEach(function (t) { df[t.w] = 0; });
    list.forEach(function (x) { Q.forEach(function (t) { if (x.nameS[t.w] || x.tagS[t.w] || x.hits[t.w]) df[t.w]++; }); });
    var avg = list.reduce(function (m, x) { return m + x.len; }, 0) / N || 1;
    var idf = {}, qmax = 0;
    Q.forEach(function (t) { idf[t.w] = Math.log(1 + (N - df[t.w] + 0.5) / (df[t.w] + 0.5)); qmax += t.k * idf[t.w] * (2 * (K1 + 1) / (2 + K1)); });
    var style = (ctx && ctx.style) || {};
    var gates = {};
    Object.keys(GATES).forEach(function (g) { gates[g] = !(ctx && ctx.themes.some(function (t) { return t.id === g || (g === 'christmas' && t.id === 'winter'); })) && !(opts.q && words(opts.q).some(function (w) { return GATES[g].indexOf(stem(w)) >= 0; })); });
    var usedNames = ctx ? Object.keys(ctx.used.names).map(function (n) { return stems(nice(n)); }) : [];
    list.forEach(function (x) {
      var rel = 0, best = null, bestV = 0;
      var norm = 1 - B + B * x.len / avg;
      Q.forEach(function (t) {
        var f = (x.nameS[t.w] ? 2 : 0) + (x.tagS[t.w] ? 1 : 0);
        /* found by a source's own (fuzzy) search but not in its words: some evidence, less for a long description */
        if (!f && x.hits[t.w]) f = (x.len > 4 ? 0.12 : 0.6) * x.hits[t.w];
        if (!f) return;
        var v = t.k * idf[t.w] * (f * (K1 + 1)) / (f + K1 * norm);
        rel += v;
        if (v > bestV) { bestV = v; best = t; }
      });
      x.relRaw = rel;
      x.why = best;
      /* style: the same icon style, pack or holiday style; then the category's prior for the style read */
      var cat = x.cat, s = own(PRIOR, cat) ? PRIOR[cat] : 0.45;
      STYLES.forEach(function (k) { var adj = (STYLE_CAT[k] || {})[cat]; if (adj) s += adj * (style[k] || 0) * 1.6; });
      if (x.family) STYLES.forEach(function (k) { if (x.family[k]) s += 0.25 * x.family[k] * (style[k] || 0) * 2; });
      if (x.styleHit) s += 0.35;
      if (ctx && ctx.used.cats[cat]) s += 0.08;
      x.style = clamp(s, 0, 1);
      x.prior = clamp((x.kin || 0) + (own(PRIOR, cat) ? PRIOR[cat] : 0.45) * 0.4, 0, 1);
      /* held back: another holiday's item, something already on the page, the same thing under another name */
      x.gate = 1;
      Object.keys(GATES).forEach(function (g) { if (gates[g] && GATES[g].some(function (w) { return x.nameS[w] || x.tagS[w]; })) x.gate = 0.15; });
      if (usedNames.some(function (u) { var k = Object.keys(u); return k.length && k.every(function (w) { return x.nameS[w]; }); })) x.gate *= 0.55;
    });
    var maxRel = list.reduce(function (m, x) { return Math.max(m, x.relRaw); }, 0) || 1;
    list.forEach(function (x) {
      x.rel = x.relRaw ? clamp(0.65 * x.relRaw / maxRel + 0.35 * Math.min(1, x.relRaw / Math.max(0.0001, qmax) * 4), 0, 1) : 0;
    });
  }
  /* Kinds that carry no topic of their own may be suggested for colour and style alone. A graphic or a photo that matches
     none of the words is about something else, so it waits. */
  var NEUTRAL = { frames: 1, shapes: 1, lines: 1, gradients: 1, waves: 1, patterns: 1, 'coolshapes-grainy': 1, 'coolshapes-solid': 1, 'blurry-blobs': 1 };
  function finalScore(x, hasQ) {
    var col = x.colour == null ? 0.5 : x.colour;
    var v = hasQ ? 0.56 * x.rel + 0.16 * x.style + 0.16 * col + 0.12 * x.prior : 0.4 * x.style + 0.4 * col + 0.2 * x.prior;
    if (hasQ && x.rel < 0.08 && !NEUTRAL[x.cat] && !x.styleHit && !x.kin) v *= 0.45;
    return v * x.gate;
  }
  function colourOf(x, ctx, recolourOn) {
    if (!ctx || !ctx.palette.length) return Promise.resolve(0.5);
    if (recolourOn && x.recolour) return Promise.resolve(x.recolour === 'shape' || x.recolour === 'mono' ? 0.9 : 0.85);
    var pal = ctx.palette;
    if (typeof x.colours === 'function') { var cs = x.colours(); return Promise.resolve(cs && cs.length ? colourFit(cs, pal) : 0.5); }
    if (x.recolour === 'shape' || x.recolour === 'mono') return Promise.resolve(0.55);
    if (!x.thumb) return Promise.resolve(0.5);
    return thumbColours(x.thumb).then(function (cs) { return cs.length ? colourFit(cs, pal) : 0.5; });
  }
  /* Similarity for MMR: same category, same words in the name, same source set. */
  function sim(a, b) {
    var an = Object.keys(a.nameS), bn = b.nameS, inter = 0;
    an.forEach(function (w) { if (bn[w]) inter++; });
    var uni = an.length + Object.keys(bn).length - inter || 1;
    return 0.4 * (a.cat === b.cat ? 1 : 0) + 0.45 * inter / uni + 0.15 * (a.src === b.src && a.sub === b.sub ? 1 : 0);
  }
  function mmr(list, n, oneCat) {
    var out = [], per = {}, cap = oneCat ? n : Math.max(2, Math.ceil(n * 0.34)), lam = 0.72;
    var cands = list.slice(0, Math.max(60, n * 3));
    while (out.length < n && cands.length) {
      var bi = -1, bv = -Infinity;
      for (var i = 0; i < cands.length; i++) {
        var x = cands[i];
        if ((per[x.cat] || 0) >= cap) continue;
        var s = 0;
        for (var j = 0; j < out.length; j++) s = Math.max(s, sim(x, out[j]));
        if (s > 0.8) continue;   /* the same thing again */
        var v = lam * x.score - (1 - lam) * s * 0.6;
        if (v > bv) { bv = v; bi = i; }
      }
      if (bi < 0) break;
      var y = cands.splice(bi, 1)[0];
      out.push(y);
      per[y.cat] = (per[y.cat] || 0) + 1;
    }
    return out;
  }

  /* ================================================================ reasons and groups */
  function themeLabel(ctx, id) { var t = (ctx && ctx.themes || []).filter(function (x) { return x.id === id; })[0]; return t ? t.label : id; }
  function styleName(id) {
    try { var st = (LE.assets.iconStyles() || []).filter(function (x) { return x.id === id; })[0]; if (st) return st.name; } catch (e) {}
    return label(id);
  }
  function reasonOf(x, ctx) {
    if (x.rel >= 0.28 && x.why) {
      var v = x.why.via || '';
      if (/^theme:/.test(v)) return { key: v, text: 'For your ' + themeLabel(ctx, v.slice(6)) + ' design', kind: 'topic' };
      if (/^(concept|syn):/.test(v)) return { key: 'w:' + v.split(':')[1], text: 'Goes with “' + v.split(':')[1] + '”', kind: 'topic' };
      return { key: 'w:' + x.why.raw, text: 'Matches “' + x.why.raw + '”', kind: 'topic' };
    }
    if (x.styleHit === 'icon') return { key: 'style', text: 'Same icon style (' + styleName(ctx.iconStyle) + ')', kind: 'style' };
    if (x.styleHit === 'pack') return { key: 'pack', text: 'From the same illustration set', kind: 'style' };
    if (x.styleHit === 'xmas') return { key: 'xmas', text: 'Same holiday style', kind: 'style' };
    if (x.colour != null && x.colour >= 0.7 && ctx && ctx.palette.length) return { key: 'colour', text: 'Fits your colours', kind: 'colour' };
    return { key: 'more', text: 'Goes with your design', kind: 'more' };
  }
  function grouping(items, maxGroups) {
    var by = {}, order = [];
    items.forEach(function (x) {
      var k = x.reason.key;
      if (!by[k]) { by[k] = { key: k, text: x.reason.text, kind: x.reason.kind, items: [], best: 0 }; order.push(by[k]); }
      by[k].items.push(x);
      by[k].best = Math.max(by[k].best, x.score);
    });
    var rank = { topic: 0, style: 1, colour: 2, more: 3 };
    order.sort(function (a, b) { return rank[a.kind] - rank[b.kind] || b.best - a.best; });
    /* a group of one joins the group before it, so the list reads in a few lines */
    var out = [];
    order.forEach(function (g) {
      if (out.length && (g.items.length < 2 || out.length >= maxGroups)) {
        var host = out.filter(function (o) { return o.kind === g.kind; })[0] || out[out.length - 1];
        host.items = host.items.concat(g.items);
        return;
      }
      out.push(g);
    });
    return out;
  }
  function summary(ctx, items) {
    var w = [];
    if (!ctx) return '';
    var topic = items.filter(function (x) { return x.reason.kind === 'topic' && x.why; })[0];
    if (ctx.themes.length) w.push('your ' + ctx.themes[0].label + ' design');
    else if (topic) w.push('“' + topic.why.raw + '”');
    else if (ctx.terms.length) w.push('“' + ctx.terms[0].raw + '”');
    if (ctx.iconStyle) w.push('your ' + styleName(ctx.iconStyle) + ' icons');
    if (ctx.palette.length) w.push('your colours');
    return w.length ? 'For ' + (w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w[0]) : '';
  }

  /* ================================================================ suggest(), the cache, the hidden list */
  var HID = 'le-rec-hidden', RECOL = 'le-rec-recolour';
  function hidden() { var h = lsGet(HID, null) || {}; return { items: (h.items || []).slice(0, 400), cats: (h.cats || []).slice(0, 60) }; }
  function hiddenMap() { var h = hidden(), o = { items: {}, cats: {} }; h.items.forEach(function (k) { o.items[k] = 1; }); h.cats.forEach(function (k) { o.cats[k] = 1; }); return o; }
  function setHidden(h) { lsSet(HID, { items: h.items.slice(-400), cats: h.cats.slice(-60) }); clearCache(); }
  function hideItem(key) { var h = hidden(); if (h.items.indexOf(key) < 0) h.items.push(key); setHidden(h); }
  function hideCat(id) { var h = hidden(); if (h.cats.indexOf(id) < 0) h.cats.push(id); setHidden(h); }
  function recolourOn() { return lsGet(RECOL, true) !== false; }
  var CACHE = {}, ORDER = [], FLIGHT = {}, LAST = { home: null }, STATS = { compute: 0, paint: 0, runs: 0 };
  function clearCache() { CACHE = {}; ORDER = []; }
  function keyOf(c, opts) { return sig(c) + '|' + (opts.q || '') + '|' + (opts.cat || '') + '|' + (opts.n || 10) + '|' + JSON.stringify(hidden()) + '|' + recolourOn(); }
  function peek(c, opts) { opts = opts || {}; var k = keyOf(c || studio(), opts); return own(CACHE, k) ? CACHE[k] : undefined; }
  var conceptsP = null;
  function concepts() {
    var kit = K();
    if (kit && kit.concepts) return kit.concepts();
    if (!conceptsP) conceptsP = fetch((document.documentElement.getAttribute('data-root') || '').replace(/([^/])$/, '$1/') + 'assets/data/element-concepts.json').then(function (r) { return r.json(); }).then(function (j) {
      var syn = {};
      (j.synonyms || []).forEach(function (g) { g.forEach(function (a) { syn[a] = (syn[a] || []).concat(g.filter(function (b) { return b !== a; })); }); });
      return { syn: syn, con: j.concepts || {} };
    }).catch(function () { return { syn: {}, con: {} }; });
    return conceptsP;
  }
  /* LE.recommend.suggest(ctx, { q, cat, n, explicit }) → Promise<{ items, groups, why, context, ms } | null>
     q: words to suggest for (a text's words, a search), cat: one category only, n: how many (10). */
  function suggest(c, opts) {
    c = c || studio();
    opts = opts || {};
    if (!c || !c.S || !c.S.project) return Promise.resolve(null);
    var key = keyOf(c, opts);
    if (own(CACHE, key)) return Promise.resolve(CACHE[key]);
    if (FLIGHT[key]) return FLIGHT[key];
    var t0 = now();
    var job = FLIGHT[key] = Promise.all([contextAsync(c), concepts(), LE.assets ? Promise.resolve() : need('assets')]).then(function (r) {
      var ctx = r[0];
      if (!ctx && !words(opts.q || '').length) return null;
      var Q = buildQuery(ctx, opts.q, r[1]);
      var hid = hiddenMap();
      return gather(c, ctx, Q, opts, hid).then(function (pool) {
        score(pool, Q, ctx, opts);
        var hasQ = Q.length > 0 && pool.list.some(function (x) { return x.rel > 0; });
        var rec = recolourOn();
        var list = pool.list.filter(function (x) { return !hid.items[x.key] && !hid.cats[x.cat] && !(ctx && ctx.used.keys[x.key]); });
        list.forEach(function (x) { x.score = finalScore(x, hasQ); });
        list.sort(function (a, b) { return b.score - a.score; });
        var n = opts.n || 10;
        var short = list.slice(0, Math.max(40, n * 3));
        /* Colour fit for the shortlist (fixed-colour items read their colours; a few at a time, within a budget) */
        var t1 = now();
        var k = 0;
        function more() {
          if (k >= short.length || now() - t1 > 700) return Promise.resolve();
          var batch = short.slice(k, k + 8);
          k += 8;
          return Promise.all(batch.map(function (x) { return colourOf(x, ctx, rec).then(function (v) { x.colour = v; }); })).then(more);
        }
        return more().then(function () {
          short.forEach(function (x) { x.score = finalScore(x, hasQ); });
          short.sort(function (a, b) { return b.score - a.score; });
          var picks = mmr(short, n, !!opts.cat);
          picks.forEach(function (x) { x.reason = reasonOf(x, ctx); });
          var groups = grouping(picks, opts.n > 12 ? 6 : 3);
          var ordered = [].concat.apply([], groups.map(function (g) { return g.items; }));
          var fixed = function (arr) { var f = arr.filter(function (x) { return !(rec && x.recolour) && x.colour != null; }); return f.length ? f.reduce(function (m, x) { return m + x.colour; }, 0) / f.length : null; };
          var res = {
            items: ordered.map(function (x) { return out(x); }), groups: groups.map(function (g) { return { key: g.key, text: g.text, kind: g.kind, items: g.items.map(out) }; }),
            why: summary(ctx, picks), context: ctx, query: Q.map(function (t) { return { w: t.raw, k: Math.round(t.k * 100) / 100, via: t.via }; }),
            ms: Math.round(now() - t0), pool: pool.list.length, debug: { fixedFitTop: fixed(picks), fixedFitRest: fixed(short.slice(n)) }
          };
          if (!res.items.length) res = null;
          STATS.compute = Math.round(now() - t0);
          STATS.runs++;
          return res;
        });
      });
    }).then(function (res) {
      delete FLIGHT[key];
      CACHE[key] = res;
      ORDER.push(key);
      while (ORDER.length > 12) delete CACHE[ORDER.shift()];
      return res;
    }, function (e) { delete FLIGHT[key]; throw e; });
    return job;
  }
  function out(x) {
    return { key: x.key, cat: x.cat, catTitle: x.catTitle || null, kind: x.kind, id: x.id, name: x.name, text: (x.name + ' ' + (x.tags || '') + ' ' + (x.catWords || '')).toLowerCase(),
      score: Math.round(x.score * 1000) / 1000, rel: Math.round(x.rel * 1000) / 1000, style: Math.round(x.style * 1000) / 1000, colour: x.colour == null ? null : Math.round(x.colour * 1000) / 1000,
      recolour: x.recolour || null, reason: x.reason ? x.reason.text : '', _x: x };
  }

  /* ================================================================ tiles: recoloured previews, inserting in the palette */
  var URLS = {};
  function blobUrl(key, markup) {
    if (URLS[key]) return URLS[key];
    return (URLS[key] = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' })));
  }
  function monoThumb(id, col) {
    var A = LE.assets, set = id.split(':')[0];
    var ready = set === 'withicons' ? A.load('withicons').then(function () {
      var m = /^withicons:([\w-]+)\/([\w-]+)$/.exec(id);
      if (!m || A.hasIconStyle(m[1], m[2])) return;
      return A.loadIconAcross(m[2]).catch(function () { return A.loadStyle(m[1]); });
    }) : A.load(set);
    return ready.then(function () { return blobUrl(id + '|' + col, A.svg(id, { color: col })); });
  }
  function illusThumb(id, map, plain) {
    var k = id + '|' + JSON.stringify(map);
    if (URLS[k]) return Promise.resolve(URLS[k]);
    /* Painted illustrations (the watercolour flowers) are pictures, not SVG: wrapping their bytes as an SVG drew a broken
       tile. They keep their own thumbnail. */
    return LE.illus.load(id).then(function (svg) {
      if (typeof svg !== 'string' || !/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(svg)) return plain || null;
      return blobUrl(k, LE.illus.recolor(svg, map));
    });
  }
  /* The Elements item for a suggestion: its tile, its preview in the palette, and an insert that recolours. */
  function toItem(c, r, ctx, mode) {
    var x = r._x, base = x.item ? Object.assign({}, x.item) : { kind: x.kind, id: x.id, name: x.name };
    var rec = recolourOn() && ctx && ctx.palette.length;
    var ink = rec ? inkFor(ctx) : null;
    if (rec && x.recolour === 'shape' && ink) base.color = ink;
    if (rec && x.recolour === 'mono' && ink) base.thumb = monoThumb(x.id, ink);
    if (rec && x.recolour === 'sticker' && (role(ctx, 'primary') || ink)) base.thumb = monoThumb(x.id, role(ctx, 'primary') || ink);
    if (rec && x.recolour === 'illus' && LE.illus && Object.keys(illusMap(ctx)).length) base.thumb = illusThumb(x.id, illusMap(ctx), base.thumb || x.thumb);
    var plain = Object.assign({}, base);
    delete plain.insert;
    var add = x.item && x.item.insert ? x.item.insert : null;
    base.insert = function (cc) {
      cc = cc || c;
      if (mode && mode.hiding) { mode.hide(r); return null; }
      var before = {};
      cc.scene.layers().forEach(function (l) { before[l.id] = 1; });
      var res = add ? add(cc) : K().insertItem(cc, plain);
      if (rec && x.recolour && x.recolour !== 'shape') Promise.resolve(res).then(function () { return newLayer(cc, before); }).then(function (lid) { if (lid) recolourLayer(cc, lid, x, ctx); });
      return res;
    };
    base._rec = r;
    return base;
  }
  function newLayer(c, before) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function look() {
        var hit = c.scene.layers().filter(function (l) { return !before[l.id] && !l.groupId; }).pop();
        if (hit) return res(hit.id);
        if (Date.now() - t0 > 5000) return res(null);
        setTimeout(look, 60);
      })();
    });
  }
  function recolourLayer(c, lid, x, ctx) {
    var l = c.L(lid);
    if (!l || l.type !== 'svg' || typeof l.svg !== 'string') return;
    var orig = l.svg, next = null;
    try {
      if ((x.recolour === 'mono' || x.recolour === 'sticker') && l.assetId) next = LE.assets.svg(l.assetId, { color: x.recolour === 'sticker' ? (role(ctx, 'primary') || inkFor(ctx)) : inkFor(ctx) });
      else if (x.recolour === 'illus' && LE.illus && LE.illus.recolor) next = LE.illus.recolor(orig, illusMap(ctx));
    } catch (e) { next = null; }
    if (!next || next === orig) return;
    c.patch(lid, { svg: next });
    c.toast('Added in your colours', { action: { label: 'Original colours', fn: function () { if (c.L(lid)) c.patch(lid, { svg: orig }); } } });
  }

  /* ================================================================ 3. where suggestions show */
  function kit() { return K(); }
  function tilesInto(c, host, res, ctx, mode, cls) {
    var g = c.h('<div class="el-recs" role="group"></div>');
    res.forEach(function (r) {
      var it = toItem(c, r, ctx, mode);
      var t = kit().itemTile(c, it, 'el-rec ' + kit().kindCls(it));
      t.setAttribute('data-rec', r.key);
      t.setAttribute('data-rec-cat', r.cat);
      if (it.color) t.style.setProperty('--rec-ink', it.color);
      if (r.reason) t.title = (it.name || r.name) + ' · ' + r.reason;
      g.appendChild(t);
    });
    if (cls) g.classList.add(cls);
    [].forEach.call(g.children, function (t, i) { t.tabIndex = i ? -1 : 0; });
    kit().rove(g, '.el-item');
    host.appendChild(g);
    kit().paintLazy(c, g);
    return g;
  }
  function catName(r) {
    var k = kit(), ct = k && k.catById ? k.catById(r.cat) : null;
    return (ct && ct.title) || r.catTitle || label(r.cat);
  }
  /* The "Adjust" row: colours on or off, tap to hide, stop a category, bring hidden ones back. */
  function adjustBar(c, s, res, mode, redraw) {
    var bar = c.h('<div class="el-rec-adj" role="group" aria-label="Adjust suggestions"></div>');
    var tog = c.ui.toggle('Match my colours', recolourOn(), function (on) { lsSet(RECOL, !!on); clearCache(); redraw(); }, 'Suggestions take your design’s colours when you add them');
    tog.classList.add('is-compact');
    bar.appendChild(tog);
    bar.appendChild(c.h('<p class="el-rec-tip">Tap a suggestion to hide it.</p>'));
    var cats = {};
    (res ? res.items : []).forEach(function (r) { if (!cats[r.cat]) cats[r.cat] = catName(r); });
    var ids = Object.keys(cats);
    if (ids.length) {
      var row = c.h('<div class="el-rec-cats"><span>Stop suggesting:</span></div>');
      ids.forEach(function (id) {
        var b = c.h('<button type="button" class="sx-chip el-rec-stop" data-cat="' + esc(id) + '">' + esc(cats[id]) + '</button>');
        b.onclick = function () {
          hideCat(id);
          c.toast('No more ' + cats[id].toLowerCase() + ' in suggestions', { action: { label: 'Undo', fn: function () { var h = hidden(); h.cats = h.cats.filter(function (x) { return x !== id; }); setHidden(h); redraw(); } } });
          redraw();
        };
        row.appendChild(b);
      });
      bar.appendChild(row);
    }
    var h = hidden(), nh = h.items.length + h.cats.length;
    var foot = c.h('<div class="el-rec-foot"></div>');
    if (nh) {
      var back = c.h('<button type="button" class="sx-link el-rec-reset">Show hidden ones again (' + nh + ')</button>');
      back.onclick = function () { setHidden({ items: [], cats: [] }); redraw(); };
      foot.appendChild(back);
    }
    var done = c.h('<button type="button" class="btn btn-ghost btn-sm el-rec-done">Done</button>');
    done.onclick = function () { mode.set(false); };
    foot.appendChild(done);
    bar.appendChild(foot);
    return bar;
  }
  function makeMode(c, s, redraw) {
    var mode = { hiding: false };
    mode.set = function (on) {
      mode.hiding = !!on;
      s.classList.toggle('is-hiding', mode.hiding);
      var b = s.querySelector('.el-rec-adjust');
      if (b) b.setAttribute('aria-expanded', String(mode.hiding));
      var bar = s.querySelector('.el-rec-adj');
      if (bar) bar.hidden = !mode.hiding;
      [].forEach.call(s.querySelectorAll('.el-item[data-rec]'), function (t) {
        var nm = t.getAttribute('title') || '';
        nm = nm.split(' · ')[0];
        t.setAttribute('aria-label', mode.hiding ? 'Hide ' + nm + ' from suggestions' : nm);
      });
    };
    mode.hide = function (r) {
      hideItem(r.key);
      var t = s.querySelector('.el-item[data-rec="' + r.key.replace(/["\\]/g, '\\$&') + '"]');
      if (t) t.remove();
      c.toast('Hidden from suggestions', { action: { label: 'Undo', fn: function () { var h = hidden(); h.items = h.items.filter(function (x) { return x !== r.key; }); setHidden(h); redraw(); } } });
    };
    return mode;
  }
  function drawGroups(c, host, res, mode, opts) {
    var ctx = res.context;
    res.groups.forEach(function (g) {
      var box = c.h('<div class="el-rgroup" data-group="' + esc(g.kind) + '"><p class="el-rwhy"><span class="el-rchip">' + esc(g.text) + '</span></p></div>');
      tilesInto(c, box, g.items, ctx, mode, opts && opts.big ? 'is-big' : '');
      host.appendChild(box);
    });
  }

  /* Elements home: "Suggested for this design". s is the section Elements made (le-studio-elements.js recommendSec). */
  function section(c, s) {
    c = c || studio();
    if (!s || !kit()) return;
    var t0 = now();
    var h3 = s.querySelector('.el-sec-h h3');
    if (h3) h3.textContent = 'Suggested for this design';
    s.classList.add('el-sec-recs');
    s.setAttribute('aria-label', 'Suggested for this design');
    var head = s.querySelector('.el-sec-h');
    if (head && !head.querySelector('.el-rec-acts')) {
      var acts = c.h('<span class="el-rec-acts"><button type="button" class="sx-link el-rec-adjust" aria-expanded="false" data-le-help="el.recommended.adjust" data-le-help-at="none">Adjust</button><button type="button" class="sx-link el-rec-all" aria-label="See all suggestions">See all</button></span>');
      head.appendChild(acts);
      if (!head.querySelector('.el-why')) head.appendChild(c.h('<small class="el-why"></small>'));
    }
    var body = s.querySelector('.el-sec-b');
    var drawn = null;
    var mode = makeMode(c, s, function () { drawn = null; run(true); });
    s.querySelector('.el-rec-adjust').onclick = function () { mode.set(!mode.hiding); if (mode.hiding) { var f = s.querySelector('.el-rec-adj input, .el-rec-adj button'); if (f) f.focus({ preventScroll: true }); } };
    s.querySelector('.el-rec-all').onclick = function () { var k = kit(); if (k) k.open('suggested'); };
    function draw(res) {
      if (!s.isConnected) return;
      if (res === drawn) return;
      drawn = res;
      body.innerHTML = '';
      if (!res || !res.items.length) { s.hidden = true; return; }
      s.querySelector('.el-why').textContent = res.why || '';
      var bar = adjustBar(c, s, res, mode, function () { drawn = null; run(true); });
      bar.hidden = !mode.hiding;
      body.appendChild(bar);
      drawGroups(c, body, { context: res.context, groups: trimGroups(res.groups, 8) }, mode);
      s.hidden = false;
      mode.set(mode.hiding);
      STATS.paint = Math.round(now() - t0);
    }
    function run(force) {
      var o = { n: 8 };
      var hit = peek(c, o);
      if (hit !== undefined) { draw(hit); return; }
      if (!force && LAST.home && LAST.home.sig && drawn == null) draw(LAST.home.res);   /* the last ones at once, the fresh ones in a moment */
      suggest(c, o).then(function (res) { LAST.home = { sig: sig(c), res: res }; draw(res); }, function () { if (!drawn) s.hidden = true; });
    }
    s.__recRun = run;
    run(false);
  }
  function trimGroups(groups, n) {
    var left = n, out = [];
    groups.forEach(function (g) { if (left <= 0) return; var items = g.items.slice(0, left); left -= items.length; if (items.length) out.push({ key: g.key, text: g.text, kind: g.kind, items: items }); });
    return out;
  }
  /* The search's no-results state, and a category page with nothing for the words: suggestions instead of nothing. */
  function fallback(c, host, q, o) {
    c = c || studio();
    o = o || {};
    if (!host || !kit()) return Promise.resolve(null);
    var box = c.h('<div class="el-rec-fallback" hidden><h4 class="el-gh">Suggested for this design instead</h4></div>');
    host.appendChild(box);
    var opts = { q: q || '', n: 8, explicit: true };
    if (o.cat && o.cat !== 'suggested') opts.cat = o.cat;
    var mode = { hiding: false };
    return suggest(c, opts).then(function (res) {
      if ((!res || !res.items.length) && opts.cat) { delete opts.cat; return suggest(c, opts); }
      return res;
    }).then(function (res) {
      if (!box.isConnected || !res || !res.items.length) { box.remove(); return null; }
      tilesInto(c, box, res.items.slice(0, 8), res.context, mode);
      box.hidden = false;
      return res;
    }, function () { box.remove(); return null; });
  }
  /* A page of its own (Elements › Suggested for this design): every group, more of each, for the design or for words. */
  function page(c, host, o) {
    c = c || studio();
    o = o || {};
    var q = String(o.q || '').trim();
    var wrap = c.h('<div class="el-rec-page"></div>');
    host.appendChild(wrap);
    var mode = null;
    function draw() {
      wrap.innerHTML = '<div class="el-gskel is-grid">' + new Array(13).join('<i class="sx-skel"></i>') + '</div>';
      suggest(c, { q: q, n: 32, explicit: !!q }).then(function (res) {
        if (!wrap.isConnected) return;
        wrap.innerHTML = '';
        if (!res || !res.items.length) {
          wrap.appendChild(c.h('<div class="el-empty"><b>' + (q ? 'Nothing to suggest for “' + esc(q) + '” yet' : 'Nothing to suggest yet') + '</b><p>' + (q ? 'Try other words.' : 'Add a headline or a picture and suggestions that go with it show here.') + '</p></div>'));
          return;
        }
        var ctx = res.context;
        wrap.appendChild(readOut(c, ctx, q));
        mode = makeMode(c, wrap, draw);
        var adj = c.h('<div class="el-rec-adjrow"><button type="button" class="sx-link el-rec-adjust" aria-expanded="false">Adjust suggestions</button></div>');
        wrap.appendChild(adj);
        var bar = adjustBar(c, wrap, res, mode, draw);
        bar.hidden = true;
        wrap.appendChild(bar);
        adj.querySelector('button').onclick = function () { mode.set(!mode.hiding); };
        drawGroups(c, wrap, res, mode, { big: true });
      }, function () { wrap.innerHTML = '<p class="sx-note">Suggestions did not load. Try again in a moment.</p>'; });
    }
    draw();
  }
  /* What was read from the design: the words, the themes, the style and the palette (transparency). */
  function readOut(c, ctx, q) {
    var bits = [];
    if (q) bits.push('“' + q + '”');
    if (ctx) {
      if (ctx.themes.length) bits.push(ctx.themes.map(function (t) { return t.label; }).join(', '));
      else if (!q && ctx.terms.length) bits.push(ctx.terms.slice(0, 3).map(function (t) { return t.raw; }).join(', '));
      bits.push(ctx.styleTop);
    }
    var el = c.h('<div class="el-rec-read"><p><span>Reading</span> ' + esc(bits.join(' · ')) + '</p><div class="el-rec-pal" aria-label="Your colours"></div></div>');
    (ctx ? ctx.palette : []).forEach(function (p) { var i = document.createElement('i'); i.style.background = p.hex; i.title = p.role + ' ' + p.hex; el.querySelector('.el-rec-pal').appendChild(i); });
    if (!ctx || !ctx.palette.length) el.querySelector('.el-rec-pal').remove();
    return el;
  }

  /* ================================================================ live: a change re-suggests (debounced, idle) */
  var timer = 0;
  function onChange(c) {
    clearTimeout(timer);
    timer = setTimeout(function () {
      idle(function () {
        if (!c || !c.S || !c.S.project) return;
        var s = c.S.panel === 'elements' && c.E && c.E.panelBody ? c.E.panelBody.querySelector('.el-main > .el-sec-recs') : null;
        if (s && s.__recRun && s.isConnected) { s.__recRun(false); return; }
        if (c.scene && c.scene.layers().length) suggest(c, { n: 8 }).then(function (res) { LAST.home = { sig: sig(c), res: res }; }, function () {});
      }, 2000);
    }, 700);
  }
  hook('change', onChange);
  hook('page', onChange);
  hook('ready', onChange);

  /* A selected text's "Suggestions" (its toolbar chip, the right-click menu): Elements, with suggestions for its words. */
  var CMDS = P._cmds = P._cmds || {};
  CMDS.suggestFor = function (c) {
    c = c || studio();
    var l = c.one ? c.one() : null;
    var q = l && l.type === 'text' ? words(l.text).slice(0, 6).join(' ') : '';
    c.openPanel('elements', { tab: 'suggested', cq: q });
  };

  /* The page of suggestions is a hidden Elements category (no tile, no row). */
  var cats = LE.elementsCategories = LE.elementsCategories || [];
  cats.push({ id: 'suggested', title: 'Suggested for this design', hidden: true, desc: '', keywords: 'suggest suggestions recommended ideas',
    open: function (c, host, o) { page(c || studio(), host, o || {}); } });

  LE.recommend = {
    __v: 1,
    context: function (c) { return context(c || studio()); }, suggest: suggest, peek: peek, colourFit: colourFit, svgColours: svgColours, oklab: lab,
    section: section, fallback: fallback, page: page, themes: function () { return THEMES.map(function (t) { return { id: t.id, label: t.label }; }); },
    hidden: hidden, hideItem: hideItem, hideCat: hideCat, unhideAll: function () { setHidden({ items: [], cats: [] }); },
    recolour: function (on) { if (on != null) { lsSet(RECOL, !!on); clearCache(); } return recolourOn(); },
    stats: function () { return Object.assign({}, STATS); }, clear: clearCache, signature: function (c) { return sig(c || studio()); }
  };
})();
