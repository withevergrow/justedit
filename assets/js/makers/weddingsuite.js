/* Quick maker: wedding suite. The person picks a tradition and gets that tradition's events as a matching set, one
   page per event (the main ceremony first), plus an optional save the date, RSVP card, menu, welcome sign and
   thank-you card. Names, dates and venues are typed once for the whole set.

   Fifteen traditions (docs/MAKERS.md, "Wedding suite", with sources): Christian (Protestant), Catholic, Hindu (North
   and South Indian), Sikh, Jewish, Muslim, Chinese, Buddhist, Jain, Parsi, Nigerian, Greek Orthodox, civil and
   interfaith. Wording is neutral everywhere: Partner 1 and Partner 2, never an assumed bride and groom. Religious
   lines (the bismillah, an invocation, a verse) are off unless the person turns them on.

   Ten looks, drawn in each tradition's own colours and motifs: three luxury (gilded, noir, jewel), heritage,
   botanical, arch, pastel, modern, minimal and photo. Hebrew and Arabic lines are wrapped in right-to-left marks so
   their punctuation and numbers sit correctly in a left-to-right canvas. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var RLM = '‏';
  var RTL_RE = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
  function bidi(s) { return s && RTL_RE.test(s) ? RLM + s + RLM : s; }

  /* ---------- Languages: a title line in the tradition's script ---------- */
  var LANGS = {
    hi: { name: 'Hindi', font: 'Tiro Devanagari Hindi', text: 'शुभ विवाह' },
    pa: { name: 'Punjabi', font: 'Noto Serif Gurmukhi', text: 'ਸ਼ੁਭ ਵਿਆਹ', sikh: 'ਅਨੰਦ ਕਾਰਜ' },
    ta: { name: 'Tamil', font: 'Noto Serif Tamil', text: 'திருமண அழைப்பிதழ்' },
    gu: { name: 'Gujarati', font: 'Noto Serif Gujarati', text: 'શુભ લગ્ન' },
    he: { name: 'Hebrew', font: 'Frank Ruhl Libre', text: 'קול ששון וקול שמחה' },
    ar: { name: 'Arabic', font: 'Amiri', text: 'بارك الله لكما' },
    ur: { name: 'Urdu', font: 'Noto Nastaliq Urdu', text: 'دعوتِ نکاح', lh: 1.9 },
    zh: { name: 'Chinese', font: 'Noto Sans SC', text: '百年好合' },
    el: { name: 'Greek', font: 'EB Garamond', text: 'Με την ευλογία του Θεού' }
  };
  /* The family for text the person types in another script (names in Devanagari, Hebrew, Arabic…). */
  function scriptFont(text, fallback) {
    var s = String(text || '');
    if (/[ऀ-ॿ]/.test(s)) return 'Tiro Devanagari Hindi';
    if (/[਀-੿]/.test(s)) return 'Noto Serif Gurmukhi';
    if (/[஀-௿]/.test(s)) return 'Noto Serif Tamil';
    if (/[઀-૿]/.test(s)) return 'Noto Serif Gujarati';
    if (/[ঀ-৿]/.test(s)) return 'Noto Serif Bengali';
    if (/[ఀ-౿]/.test(s)) return 'Noto Serif Telugu';
    if (/[ಀ-೿]/.test(s)) return 'Noto Serif Kannada';
    if (/[ഀ-ൿ]/.test(s)) return 'Noto Serif Malayalam';
    if (/[֐-׿]/.test(s)) return 'Frank Ruhl Libre';
    if (/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s)) return /[ٹڈڑںےۓھہۂی]/.test(s) ? 'Noto Nastaliq Urdu' : 'Amiri';
    if (/[㐀-鿿豈-﫿]/.test(s)) return 'Noto Sans SC';
    if (/[Ͱ-Ͽἀ-῿]/.test(s)) return 'EB Garamond';
    return fallback;
  }

  /* ---------- Traditions ----------
     ev: [name, days from the wedding day, time, line, flags] — flags: m = the main ceremony, d = a dress line.
     w: wording { hosts, line } for the formal voice. inv: an optional invocation (off by default). */
  var TRAD = {
    christian: { name: 'Christian', motif: 'laurel', band: 'waves', lang: '', menu: 'western',
      pal: { light: '#FAF7F1', tint: '#EEE8DC', ink: '#2E2A25', jewel: '#1F3B34', dark: '#151517', accent: '#9C8456', p2: '#A9BBA2', foil: 'gold' },
      w: { hosts: 'Together with their families', line: 'request the honour of your presence at their marriage' },
      inv: { text: '“Love is patient, love is kind.” 1 Corinthians 13:4', font: '' },
      ev: [['Rehearsal dinner', -1, '7 pm', 'Dinner with family and the wedding party'], ['The wedding ceremony', 0, '2 pm', '', { m: 1 }], ['Reception', 0, '5 pm', 'Dinner, toasts and dancing']] },
    catholic: { name: 'Catholic', motif: 'rosette', band: 'waves', lang: '', menu: 'western',
      pal: { light: '#FBF8F2', tint: '#ECE8F0', ink: '#2A2633', jewel: '#26294F', dark: '#131320', accent: '#A88A4E', p2: '#C3B6D6', foil: 'gold' },
      w: { hosts: 'Together with their families', line: 'request the honour of your presence at the celebration of their marriage' },
      inv: { text: '“Love never ends.” 1 Corinthians 13:8', font: '' },
      ev: [['Rehearsal dinner', -1, '7 pm', 'Dinner with family and the wedding party'], ['Nuptial Mass', 0, '1 pm', 'The celebration of the Sacrament of Holy Matrimony', { m: 1 }], ['Reception', 0, '5 pm', 'Dinner, toasts and dancing']] },
    'hindu-north': { name: 'Hindu, North Indian', motif: 'mandala', band: 'toran', lang: 'hi', menu: 'indian',
      pal: { light: '#FFF8EC', tint: '#FBE8CC', ink: '#4A1424', jewel: '#781530', dark: '#2A0A12', accent: '#E0951C', p2: '#C2185B', p3: '#1F6F5C', foil: 'gold' },
      w: { hosts: 'With the blessings of our elders', line: 'request the pleasure of your company at their wedding' },
      inv: { text: '॥ श्री गणेशाय नमः ॥', font: 'Tiro Devanagari Hindi' },
      ev: [['Roka', -30, '6 pm', 'The families come together to bless the engagement'], ['Mehndi', -2, '4 pm', 'An afternoon of henna, music and colour', { d: 'Colourful festive wear' }],
        ['Haldi', -1, '10 am', 'A morning of turmeric, blessings and laughter', { d: 'Wear yellow' }], ['Sangeet', -1, '7 pm', 'An evening of music and dance', { d: 'Indian festive' }],
        ['Baraat', 0, '6 pm', 'Join the procession to the wedding venue'], ['Vivah · the pheras', 0, '8 pm', 'Seven sacred rounds of the holy fire', { m: 1 }], ['Reception', 1, '7.30 pm', 'Dinner and celebration']] },
    'hindu-south': { name: 'Hindu, South Indian', motif: 'kolam', band: 'temple', lang: 'ta', menu: 'south',
      pal: { light: '#FFF9EC', tint: '#F8EBC8', ink: '#3B1E10', jewel: '#0F4A3A', dark: '#1D120A', accent: '#C8102E', p2: '#E8B021', foil: 'gold' },
      w: { hosts: 'With the blessings of our elders', line: 'solicit your gracious presence at their wedding' },
      inv: { text: 'உ', font: 'Noto Serif Tamil' },
      ev: [['Nichayathartham', -1, '10 am', 'The formal engagement, blessed by both families'], ['Reception', -1, '7 pm', 'Dinner and celebration'],
        ['Muhurtham', 0, '9 to 10.30 am', 'The auspicious hour of the wedding', { m: 1 }], ['Nalangu', 0, '4 pm', 'Songs, games and laughter between the families']] },
    sikh: { name: 'Sikh', motif: 'phulkari', band: 'phulkari', lang: 'pa', menu: 'indian',
      pal: { light: '#FFF8EE', tint: '#FDEBD3', ink: '#2B1C3F', jewel: '#1C2C5B', dark: '#121726', accent: '#E9851A', p2: '#D6336C', foil: 'gold' },
      w: { hosts: 'With the blessings of Waheguru and our elders', line: 'request the pleasure of your company at their Anand Karaj' },
      inv: { text: 'ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ', font: 'Noto Serif Gurmukhi' },
      ev: [['Kurmai', -2, '11 am', 'The engagement, with Ardas and blessings'], ['Mehndi', -2, '5 pm', 'An evening of henna, music and colour', { d: 'Colourful festive wear' }],
        ['Jaggo', -1, '9 pm', 'A night of folk song and dance'], ['Anand Karaj', 0, '10 am', 'In the presence of Sri Guru Granth Sahib Ji', { m: 1, d: 'Please cover your head and leave your shoes at the entrance' }],
        ['Reception', 0, '7 pm', 'Dinner and celebration']] },
    jewish: { name: 'Jewish', motif: 'chuppah', band: 'arches', lang: 'he', menu: 'kosher',
      pal: { light: '#FAFAF7', tint: '#E8EDF4', ink: '#1E2B45', jewel: '#1E3A68', dark: '#0F1628', accent: '#7C8DA6', p2: '#A83A3A', foil: 'platinum' },
      w: { hosts: 'Together with their families', line: 'invite you to share in their joy at their marriage' },
      inv: { text: 'בס״ד', font: 'Frank Ruhl Libre' },
      ev: [['Aufruf', -1, '9.30 am', 'Shabbat services, as the couple are called to the Torah'], ['Kabbalat panim and tisch', 0, '5 pm', 'Greeting the couple before the ceremony'],
        ['Ketubah signing', 0, '5.30 pm', 'The signing of the marriage contract'], ['Chuppah', 0, '6 pm', 'The marriage ceremony under the canopy', { m: 1 }],
        ['Reception', 0, '7 pm', 'Dinner and dancing'], ['Sheva brachot', 1, '7 pm', 'Seven blessings over dinner with family and friends']] },
    muslim: { name: 'Muslim', motif: 'star8', band: 'girih', lang: 'ur', menu: 'halal', arch: 'ogee',
      pal: { light: '#FBF8F1', tint: '#E6EFE8', ink: '#133A2E', jewel: '#0E4D3E', dark: '#0A1E19', accent: '#B08A3A', p2: '#2E6E8E', foil: 'gold' },
      w: { hosts: 'Together with their families', line: 'request the pleasure of your company at their Nikah' },
      inv: { text: 'بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', font: 'Amiri' },
      ev: [['Mangni', -30, '6 pm', 'The engagement, with blessings from both families'], ['Mehndi', -1, '6 pm', 'An evening of henna, music and colour'],
        ['Nikah', 0, '4 pm', 'The marriage ceremony', { m: 1 }], ['Walima', 1, '7 pm', 'The wedding feast']] },
    chinese: { name: 'Chinese', motif: 'xi', band: 'fret', lang: 'zh', menu: 'banquet',
      pal: { light: '#FFF7EF', tint: '#FBE2D5', ink: '#5A0F12', jewel: '#A8141C', dark: '#360A0D', accent: '#C2912A', p2: '#D4373C', foil: 'gold' },
      w: { hosts: 'With joy, our families', line: 'request the pleasure of your company at their wedding banquet' },
      inv: null,
      ev: [['Guo da li', -30, '11 am', 'The betrothal: gifts exchanged between the families'], ['Tea ceremony', 0, '10 am', 'Honouring our elders with tea'],
        ['Wedding banquet', 0, '7 pm', 'Dinner and celebration', { m: 1 }]] },
    buddhist: { name: 'Buddhist', motif: 'lotus', band: 'lotusrow', lang: '', menu: 'veg',
      pal: { light: '#FCF8F0', tint: '#F5E6D3', ink: '#3D2414', jewel: '#76300F', dark: '#22140C', accent: '#D27D25', p2: '#DFA09B', foil: 'gold' },
      w: { hosts: 'With the blessings of the Noble Triple Gem', line: 'request the pleasure of your company at their wedding' },
      inv: { text: 'Namo Buddhaya', font: '' },
      ev: [['Blessing ceremony', 0, '8 am', 'Morning chanting and blessings'], ['Wedding ceremony', 0, '10 am', 'The wedding ceremony', { m: 1 }], ['Reception', 0, '7 pm', 'Dinner and celebration']] },
    jain: { name: 'Jain', motif: 'lotus', band: 'lotusrow', lang: 'hi', menu: 'jain',
      pal: { light: '#FFFDF6', tint: '#FFF0D6', ink: '#4A2A0A', jewel: '#93250F', dark: '#2A1408', accent: '#D9981A', p2: '#2E7D4F', foil: 'gold' },
      w: { hosts: 'With the blessings of our elders', line: 'request your gracious presence at their wedding' },
      inv: { text: '॥ णमो अरिहंताणं ॥', font: 'Tiro Devanagari Hindi' },
      ev: [['Sagai', -30, '11 am', 'The engagement, blessed by both families'], ['Mada mandap', -2, '10 am', 'Sanctifying the wedding mandap'],
        ['Mehndi', -1, '4 pm', 'An afternoon of henna and music'], ['Vivah', 0, '11 am', 'The wedding ceremony', { m: 1 }], ['Reception', 0, '5 pm', 'Dinner and blessings']] },
    parsi: { name: 'Parsi', motif: 'fish', band: 'chalk', lang: 'gu', menu: 'parsi',
      pal: { light: '#FFFFFF', tint: '#F3F1EC', ink: '#26303A', jewel: '#5A2A4E', dark: '#1A1A22', accent: '#B0904F', p2: '#7A9CB8', foil: 'gold' },
      w: { hosts: 'With the blessings of Ahura Mazda', line: 'request the pleasure of your company on the auspicious occasion of their wedding' },
      inv: { text: 'With the blessings of Ahura Mazda', font: '' },
      ev: [['Madhavsaro', -4, '10 am', 'The planting of the madhavsaro, for a long and fruitful life'], ['Adarni', -3, '6 pm', 'The families exchange gifts'],
        ['Lagan', 0, '6.30 pm', 'The wedding ceremony, at sunset', { m: 1 }], ['Lagan nu bhonu', 0, '8 pm', 'The wedding dinner']] },
    nigerian: { name: 'Nigerian', motif: 'beads', band: 'asooke', lang: '', menu: 'nigerian',
      pal: { light: '#FFFDF8', tint: '#F6ECDA', ink: '#2A1B0E', jewel: '#4B1E6B', dark: '#160F0A', accent: '#C9961A', p2: '#C1272D', p3: '#00704A', foil: 'gold' },
      w: { hosts: 'With joy and thanksgiving, our families invite you to celebrate', line: 'as they join in holy matrimony' },
      inv: { text: 'To God be the glory', font: '' },
      ev: [['Traditional engagement', -1, '12 noon', 'The traditional marriage of our two families', { d: 'Aso ebi colours to follow' }], ['White wedding', 0, '11 am', 'The solemnisation of holy matrimony', { m: 1 }],
        ['Reception', 0, '3 pm', 'Dinner, dancing and celebration']] },
    greek: { name: 'Greek Orthodox', motif: 'stefana', band: 'meander', lang: 'el', menu: 'greek',
      pal: { light: '#FBFCFE', tint: '#E7EEF7', ink: '#102A4C', jewel: '#0D3B7A', dark: '#0B1424', accent: '#A8884A', p2: '#6F8F5E', foil: 'gold' },
      w: { hosts: 'With the blessing of God', line: 'request the honour of your presence at the Sacrament of Holy Matrimony' },
      inv: { text: 'With the blessing of God', font: '' },
      ev: [['Krevati', -1, '6 pm', 'Making the marital bed, with family and friends'], ['Sacrament of Holy Matrimony', 0, '4 pm', 'The services of Betrothal and Crowning', { m: 1 }],
        ['Reception', 0, '7 pm', 'Dinner, music and dancing']] },
    civil: { name: 'Civil or courthouse', motif: 'rings', band: 'rules', lang: '', menu: 'western',
      pal: { light: '#FFFFFF', tint: '#F1F0EC', ink: '#1D1D1F', jewel: '#2F3E46', dark: '#121212', accent: '#8C7B6B', p2: '#C9B9A6', foil: 'champagne' },
      w: { hosts: 'Join us as we make it official', line: 'are getting married' },
      inv: null,
      ev: [['Civil ceremony', 0, '11 am', 'The ceremony', { m: 1 }], ['Drinks and lunch', 0, '1 pm', 'Raise a glass with us'], ['Evening party', 0, '7 pm', 'Music and dancing']] },
    interfaith: { name: 'Interfaith or fusion', motif: 'vine', band: 'waves', lang: '', menu: 'western',
      pal: { light: '#FCF9F5', tint: '#F0E8EF', ink: '#2F2537', jewel: '#4A2E5C', dark: '#18121D', accent: '#B08F5C', p2: '#8FA88F', foil: 'rose' },
      w: { hosts: 'Two families, two traditions, one celebration', line: 'invite you to celebrate their marriage' },
      inv: null,
      ev: [['Welcome dinner', -1, '7 pm', 'A gathering of both families'], ['Wedding ceremony', 0, '3 pm', 'A ceremony honouring both our traditions', { m: 1 }], ['Reception', 0, '6 pm', 'Dinner and dancing']] }
  };
  var TRAD_IDS = Object.keys(TRAD);
  var WARM = { hosts: 'Together with their families', line: 'invite you to celebrate their wedding' };
  var MODERN = { hosts: '', line: 'are getting married' };

  /* Sample menus by kitchen; a person's own list replaces them. "Dish — note" puts the note on its own line. */
  var MENUS = {
    western: ['Heritage tomatoes — burrata, basil, aged balsamic', 'Roast chicken — spring vegetables, thyme jus', 'Wild mushroom risotto — for our vegetarian guests', 'Wedding cake — lemon and raspberry'],
    indian: ['Paneer tikka — smoked, with mint chutney', 'Dal makhani — slow-cooked black lentils', 'Vegetable biryani — saffron and fried onions', 'Gulab jamun — warm, with cardamom'],
    south: ['Banana-leaf feast — served the traditional way', 'Sambar and rasam — with steamed rice', 'Avial and poriyal — seasonal vegetables', 'Payasam — vermicelli, cardamom and cashew'],
    kosher: ['Challah — blessed and shared', 'Roast chicken — herbs and lemon', 'Rice pilaf — toasted almonds', 'Honey cake and fruit'],
    halal: ['Seekh kebab — with mint chutney', 'Chicken biryani — saffron and fried onions', 'Haleem — slow-cooked wheat and lentils', 'Shahi tukda — saffron bread pudding'],
    banquet: ['Roast duck — for happiness', 'Steamed whole fish — for abundance', 'Longevity noodles — for a long life together', 'Red bean soup — for a sweet life'],
    veg: ['Fresh spring rolls — herbs and peanut', 'Green curry — vegetables and tofu', 'Jasmine rice', 'Mango with sticky rice'],
    jain: ['Paneer tikka — without onion or garlic', 'Dal — tempered with cumin', 'Jeera rice', 'Kesar shrikhand — saffron yoghurt'],
    parsi: ['Patra ni machhi — fish steamed in banana leaf', 'Sali boti — mutton with crisp potato straws', 'Pulao dal', 'Lagan nu custard'],
    nigerian: ['Small chops', 'Jollof rice — with fried plantain', 'Pounded yam and egusi soup', 'Wedding cake'],
    greek: ['Mezze — tzatziki, dolmades, olives', 'Lamb kleftiko — slow-roasted with lemon', 'Spanakopita — for our vegetarian guests', 'Baklava and koufeta']
  };

  /* ---------- Hebrew date (Intl Hebrew calendar, Hebrew numerals for the day and year) ---------- */
  var ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], HUNDS = ['', 'ק', 'ר', 'ש', 'ת'];
  function gematria(n) {
    n = n % 1000;
    var s = '';
    while (n >= 400) { s += 'ת'; n -= 400; }
    if (n >= 100) { s += HUNDS[Math.floor(n / 100)]; n %= 100; }
    if (n === 15) s += 'טו'; else if (n === 16) s += 'טז';
    else { s += TENS[Math.floor(n / 10)]; s += ONES[n % 10]; }
    return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
  }
  function hebrewDate(iso, evening) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!p || typeof Intl === 'undefined') return null;
    try {
      var d = new Date(Date.UTC(+p[1], +p[2] - 1, +p[3] + (evening ? 1 : 0), 12));
      var en = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatToParts(d);
      var he = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatToParts(d);
      var part = function (ps, t) { return (ps.filter(function (x) { return x.type === t; })[0] || {}).value || ''; };
      var day = parseInt(part(en, 'day'), 10), year = parseInt(part(en, 'year'), 10), month = part(he, 'month');
      if (!day || !year || !month) return null;
      return { he: gematria(day) + ' ' + month + ' ' + gematria(year), en: day + ' ' + part(en, 'month') + ' ' + year };
    } catch (e) { return null; }
  }

  /* ---------- Events: the person's rows, else the tradition's ---------- */
  function lookup(name, tr) {
    var k = String(name || '').toLowerCase().replace(/[^a-z]+/g, '');
    if (!k) return null;
    var near = null;
    var order = [tr].concat(TRAD_IDS.map(function (id) { return TRAD[id]; }));
    for (var i = 0; i < order.length; i++) {
      var ev = order[i] ? order[i].ev : [];
      for (var j = 0; j < ev.length; j++) {
        var n = ev[j][0].toLowerCase().replace(/[^a-z]+/g, '');
        if (n === k) return ev[j];
        /* "Pheras" finds "Vivah · the pheras"; "Nikah ceremony" finds "Nikah". */
        if (!near && k.length >= 4 && n.length >= 4 && (n.indexOf(k) >= 0 || k.indexOf(n) >= 0)) near = ev[j];
      }
    }
    return near;
  }
  function eventsOf(v, tr) {
    var base = v.date || '';
    var rows = (v.events || []).filter(function (r) { return Array.isArray(r) ? r[0] : r; }).map(function (r) {
      r = Array.isArray(r) ? r : [r];
      var known = lookup(r[0], tr) || [];
      var date = /^\d{4}-\d{2}-\d{2}$/.test(r[1] || '') ? r[1] : '';
      var dateText = date ? '' : String(r[1] || '');
      if (!date && !dateText && base) date = M.rsvp.addDays(base, known[1] || 0);
      return { name: String(r[0]), date: date, dateText: dateText, time: r[2] || known[2] || '', venue: r[3] || '', line: known[3] || '', flags: known[4] || {} };
    });
    if (!rows.length) rows = tr.ev.map(function (e) { return { name: e[0], date: base ? M.rsvp.addDays(base, e[1]) : '', dateText: '', time: e[2], venue: '', line: e[3], flags: e[4] || {} }; });
    var main = -1;
    rows.forEach(function (r, i) { if (main < 0 && r.flags.m) main = i; });
    if (main < 0) rows.forEach(function (r, i) { if (main < 0 && base && r.date === base) main = i; });
    if (main < 0) main = 0;
    if (!v.events || !v.events.length) {
      /* The main ceremony takes the time typed on the form. */
      if (v.time) rows[main].time = v.time;
    }
    rows.forEach(function (r, i) { r.main = i === main; if (!r.venue) r.venue = v.venue || ''; });
    return rows;
  }
  /* The tradition's events with real dates, for the form's "Edit the events" button. */
  function defaultRows(trId, date) {
    var tr = TRAD[trId] || TRAD.christian;
    return tr.ev.map(function (e) { return [e[0], date ? M.rsvp.addDays(date, e[1]) : '', e[2], '']; });
  }

  /* ---------- Motifs: drawn into a luxe Art (pure SVG) ---------- */
  function f1(n) { return String(Math.round(n * 10) / 10); }
  function petal(cx, cy, len, wid, ang) {
    var c = Math.cos(ang), s = Math.sin(ang), px = -s, py = c;
    var tx = cx + c * len, ty = cy + s * len;
    var m1x = cx + c * len * 0.5 + px * wid, m1y = cy + s * len * 0.5 + py * wid, m2x = cx + c * len * 0.5 - px * wid, m2y = cy + s * len * 0.5 - py * wid;
    return 'M' + f1(cx) + ' ' + f1(cy) + 'Q' + f1(m1x) + ' ' + f1(m1y) + ' ' + f1(tx) + ' ' + f1(ty) + 'Q' + f1(m2x) + ' ' + f1(m2y) + ' ' + f1(cx) + ' ' + f1(cy) + 'Z';
  }
  function star(cx, cy, r1, r2, n, rot) {
    var d = '';
    for (var i = 0; i < n * 2; i++) { var a = (rot || -Math.PI / 2) + Math.PI * i / n, r = i % 2 ? r2 : r1; d += (i ? 'L' : 'M') + f1(cx + Math.cos(a) * r) + ' ' + f1(cy + Math.sin(a) * r); }
    return d + 'Z';
  }
  function fishPath(cx, cy, s, dir) {
    /* A fish facing dir (1 = right): a body of two arcs and a forked tail. */
    var x0 = cx - dir * s * 0.5, x1 = cx + dir * s * 0.5, h = s * 0.26;
    return 'M' + f1(x1) + ' ' + f1(cy) + 'Q' + f1(cx) + ' ' + f1(cy - h * 1.6) + ' ' + f1(x0) + ' ' + f1(cy) + 'Q' + f1(cx) + ' ' + f1(cy + h * 1.6) + ' ' + f1(x1) + ' ' + f1(cy) + 'Z' +
      'M' + f1(x0 + dir * s * 0.04) + ' ' + f1(cy) + 'L' + f1(x0 - dir * s * 0.28) + ' ' + f1(cy - h * 1.1) + 'L' + f1(x0 - dir * s * 0.2) + ' ' + f1(cy) + 'L' + f1(x0 - dir * s * 0.28) + ' ' + f1(cy + h * 1.1) + 'Z';
  }
  /* motif(A, id, cx, cy, s, p, p2, lw): one emblem about s wide, centred on (cx, cy). */
  function motif(A, id, cx, cy, s, p, p2, lw) {
    var r = s / 2, d = '', i;
    lw = lw || Math.max(1, s * 0.012);
    if (id === 'laurel') {
      A.laurel(cx, cy - r * 0.42, r * 0.62, p, { leaves: 8, span: 2.1, leaf: r * 0.16 });
      A.lozenge(cx, cy + r * 0.08, r * 0.08, p);
    } else if (id === 'rosette') {
      A.rosette(cx, cy, r * 0.5, p, lw, { lobes: 12, copies: 6, steps: 180, amp: 0.2 });
      A.lozenge(cx, cy, r * 0.09, p);
    } else if (id === 'mandala' || id === 'lotus') {
      if (id === 'mandala') {
        for (i = 0; i < 16; i++) d += petal(cx, cy, r * 0.94, r * 0.11, Math.PI * 2 * i / 16 + Math.PI / 16);
        A.path(d, p, lw); d = '';
        for (i = 0; i < 8; i++) d += petal(cx, cy, r * 0.7, r * 0.2, Math.PI * 2 * i / 8);
        A.path(d, p);
        A.circle(cx, cy, r * 0.26, p2 || p);
        A.circle(cx, cy, r * 0.16, p, lw * 1.2);
        A.add('<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(r * 0.82) + '" fill="none" stroke="' + A.paint(p) + '" stroke-width="' + f1(lw * 1.4) + '" stroke-dasharray="0.01 ' + f1(r * 0.12) + '" stroke-linecap="round"/>');
      } else {
        var base = cy + r * 0.32;
        [-1.15, -0.62, 0.62, 1.15].forEach(function (a) { d += petal(cx, base, r * 0.82, r * 0.2, -Math.PI / 2 + a * 0.82); });
        A.path(d, p2 || p, 0, { opacity: 0.9 });
        A.path(petal(cx, base, r * 0.98, r * 0.24, -Math.PI / 2), p);
        A.path('M' + f1(cx - r * 0.7) + ' ' + f1(base + r * 0.06) + 'Q' + f1(cx) + ' ' + f1(base + r * 0.3) + ' ' + f1(cx + r * 0.7) + ' ' + f1(base + r * 0.06), p, lw * 1.3);
        A.beads(cx - r * 0.5, base + r * 0.38, cx + r * 0.5, base + r * 0.38, p, lw * 1.2, r * 0.16);
      }
    } else if (id === 'kolam') {
      /* A pulli kolam: a diamond of dots, a looping line around them and four lobes. */
      var g = r * 0.24;
      [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]].forEach(function (q) { A.circle(cx + q[0] * g, cy + q[1] * g, lw * 1.6, p); });
      A.path('M' + f1(cx) + ' ' + f1(cy - 2.6 * g) + 'C' + f1(cx + 1.6 * g) + ' ' + f1(cy - 2.6 * g) + ' ' + f1(cx + 1.2 * g) + ' ' + f1(cy - 1.2 * g) + ' ' + f1(cx + 2.6 * g) + ' ' + f1(cy) +
        'C' + f1(cx + 1.2 * g) + ' ' + f1(cy + 1.2 * g) + ' ' + f1(cx + 1.6 * g) + ' ' + f1(cy + 2.6 * g) + ' ' + f1(cx) + ' ' + f1(cy + 2.6 * g) +
        'C' + f1(cx - 1.6 * g) + ' ' + f1(cy + 2.6 * g) + ' ' + f1(cx - 1.2 * g) + ' ' + f1(cy + 1.2 * g) + ' ' + f1(cx - 2.6 * g) + ' ' + f1(cy) +
        'C' + f1(cx - 1.2 * g) + ' ' + f1(cy - 1.2 * g) + ' ' + f1(cx - 1.6 * g) + ' ' + f1(cy - 2.6 * g) + ' ' + f1(cx) + ' ' + f1(cy - 2.6 * g) + 'Z', p, lw * 1.3);
      [0, 1, 2, 3].forEach(function (k) { var a = Math.PI / 4 + k * Math.PI / 2; A.path(petal(cx + Math.cos(a) * g * 1.1, cy + Math.sin(a) * g * 1.1, g * 1.5, g * 0.42, a), p2 || p, lw); });
      A.circle(cx, cy, r * 0.96, p, lw * 0.8, { dash: '0.01 ' + f1(r * 0.1) });
    } else if (id === 'phulkari') {
      /* Bagh embroidery: an eight-point star of two squares, a diamond inside and darning-stitch rays. */
      A.path(star(cx, cy, r * 0.9, r * 0.52, 8, -Math.PI / 2), p);
      A.path(star(cx, cy, r * 0.58, r * 0.34, 8, -Math.PI / 2 + Math.PI / 8), p2 || p);
      A.path('M' + f1(cx) + ' ' + f1(cy - r * 0.26) + 'L' + f1(cx + r * 0.26) + ' ' + f1(cy) + 'L' + f1(cx) + ' ' + f1(cy + r * 0.26) + 'L' + f1(cx - r * 0.26) + ' ' + f1(cy) + 'Z', p);
      for (i = 0; i < 8; i++) { var a8 = Math.PI * 2 * i / 8; A.rule(cx + Math.cos(a8) * r * 0.08, cy + Math.sin(a8) * r * 0.08, cx + Math.cos(a8) * r * 0.2, cy + Math.sin(a8) * r * 0.2, p2 || p, lw); }
    } else if (id === 'chuppah') {
      /* A canopy on four poles with a draped edge, and a small pomegranate. */
      var tY = cy - r * 0.55, bY = cy + r * 0.62, L = cx - r * 0.82, R = cx + r * 0.82;
      d = 'M' + f1(L) + ' ' + f1(tY) + 'Q' + f1(cx) + ' ' + f1(tY - r * 0.4) + ' ' + f1(R) + ' ' + f1(tY);
      for (i = 0; i < 6; i++) { var x0 = R - (R - L) * i / 6, x1 = R - (R - L) * (i + 1) / 6; d += 'Q' + f1((x0 + x1) / 2) + ' ' + f1(tY + r * 0.2) + ' ' + f1(x1) + ' ' + f1(tY); }
      A.path(d, p, lw * 1.3);
      [L + r * 0.05, cx - r * 0.28, cx + r * 0.28, R - r * 0.05].forEach(function (x, k) { A.rule(x, tY + (k === 1 || k === 2 ? r * 0.05 : 0), x, bY, p, lw * (k === 1 || k === 2 ? 0.7 : 1.3)); });
      A.rule(L - r * 0.08, bY, R + r * 0.08, bY, p, lw);
      A.circle(cx, cy + r * 0.2, r * 0.13, p2 || p);
      A.path('M' + f1(cx - r * 0.05) + ' ' + f1(cy + r * 0.08) + 'L' + f1(cx) + ' ' + f1(cy + r * 0.02) + 'L' + f1(cx + r * 0.05) + ' ' + f1(cy + r * 0.08) + 'Z', p2 || p);
    } else if (id === 'star8') {
      /* Khatam: two squares in an eight-point star, an octagon inside, a ring of arches outside. */
      A.path(star(cx, cy, r * 0.62, r * 0.47, 8, -Math.PI / 2), p, lw * 1.3);
      A.path(star(cx, cy, r * 0.36, r * 0.33, 8, -Math.PI / 2 + Math.PI / 8), p2 || p, lw);
      A.circle(cx, cy, r * 0.12, p);
      for (i = 0; i < 16; i++) { var a16 = Math.PI * 2 * i / 16, ax = cx + Math.cos(a16) * r * 0.82, ay = cy + Math.sin(a16) * r * 0.82; A.circle(ax, ay, r * 0.07, p, lw); }
      A.circle(cx, cy, r * 0.96, p, lw * 0.7);
    } else if (id === 'fish') {
      /* Two fish facing a flower: the auspicious pair of Parsi chalk patterns. */
      A.path(fishPath(cx - r * 0.5, cy, r * 0.7, 1), p);
      A.path(fishPath(cx + r * 0.5, cy, r * 0.7, -1), p);
      for (i = 0; i < 6; i++) A.path(petal(cx, cy - r * 0.02, r * 0.2, r * 0.07, Math.PI * 2 * i / 6), p2 || p);
      A.beads(cx - r * 0.85, cy + r * 0.5, cx + r * 0.85, cy + r * 0.5, p, lw * 1.2, r * 0.12);
      A.beads(cx - r * 0.85, cy - r * 0.5, cx + r * 0.85, cy - r * 0.5, p, lw * 1.2, r * 0.12);
    } else if (id === 'beads') {
      /* A coral bead necklace with gold spacers. */
      for (i = 0; i <= 16; i++) {
        var ab = Math.PI * 0.12 + Math.PI * 0.76 * i / 16, bx = cx + Math.cos(ab) * r * 0.86, by = cy - r * 0.42 + Math.sin(ab) * r * 0.86;
        if (i % 2) A.circle(bx, by, r * 0.05, p); else A.circle(bx, by, r * 0.085, p2 || p);
      }
      A.lozenge(cx, cy + r * 0.62, r * 0.14, p);
      A.circle(cx, cy + r * 0.62, r * 0.05, p2 || p);
    } else if (id === 'stefana') {
      /* Two wedding crowns (stefana) of leaves joined by a ribbon. */
      [-1, 1].forEach(function (sd) {
        var ccx = cx + sd * r * 0.42, rr = r * 0.34, dl = '';
        for (var k = 0; k < 14; k++) { var ak = Math.PI * 2 * k / 14; dl += petal(ccx + Math.cos(ak) * rr, cy + Math.sin(ak) * rr, rr * 0.38, rr * 0.12, ak + Math.PI / 2 + 0.5); }
        A.path(dl, p2 || p);
        A.circle(ccx, cy, rr, p, lw);
      });
      A.path('M' + f1(cx - r * 0.42) + ' ' + f1(cy - r * 0.34) + 'C' + f1(cx - r * 0.2) + ' ' + f1(cy - r * 0.7) + ' ' + f1(cx + r * 0.2) + ' ' + f1(cy - r * 0.7) + ' ' + f1(cx + r * 0.42) + ' ' + f1(cy - r * 0.34), p, lw * 1.6);
    } else if (id === 'rings') {
      A.circle(cx - r * 0.2, cy + r * 0.05, r * 0.4, p, lw * 2);
      A.circle(cx + r * 0.2, cy + r * 0.05, r * 0.4, p, lw * 2);
      A.path(star(cx + r * 0.52, cy - r * 0.55, r * 0.14, r * 0.04, 4, -Math.PI / 2), p);
    } else if (id === 'vine') {
      A.sprig(cx - r * 0.9, cy + r * 0.3, r * 1.1, -0.35, p2 || p, lw, { leaves: 6, bend: 0.3 });
      A.sprig(cx + r * 0.9, cy + r * 0.3, r * 1.1, Math.PI + 0.35, p2 || p, lw, { leaves: 6, bend: -0.3 });
      A.circle(cx - r * 0.13, cy - r * 0.05, r * 0.24, p, lw * 1.6);
      A.circle(cx + r * 0.13, cy - r * 0.05, r * 0.24, p, lw * 1.6);
    }
  }
  /* A horizontal band of the tradition's pattern across (x, y, w, h). */
  function band(A, id, x, y, w, h, p, p2, p3, lw) {
    var d = '', i, n;
    lw = lw || Math.max(1, h * 0.04);
    if (id === 'toran') {
      /* Marigold strings and mango leaves, hanging in swags. */
      n = Math.max(4, Math.round(w / (h * 1.6)));
      var sw = w / n;
      for (i = 0; i < n; i++) {
        var sx = x + i * sw;
        for (var k = 0; k <= 10; k++) {
          var t = k / 10, bx = sx + sw * t, by = y + h * 0.18 + Math.sin(Math.PI * t) * h * 0.42;
          A.circle(bx, by, h * 0.075, k % 2 ? p : (p2 || p));
        }
        A.path(petal(sx + sw / 2, y + h * 0.62, h * 0.36, h * 0.1, Math.PI / 2), p3 || p);
      }
      A.rule(x, y + h * 0.12, x + w, y + h * 0.12, p, lw);
    } else if (id === 'temple') {
      /* A Kanjivaram temple border: a row of triangles between two rules. */
      n = Math.max(6, Math.round(w / (h * 0.7)));
      var tw = w / n;
      for (i = 0; i < n; i++) d += 'M' + f1(x + i * tw) + ' ' + f1(y + h * 0.82) + 'L' + f1(x + i * tw + tw / 2) + ' ' + f1(y + h * 0.22) + 'L' + f1(x + (i + 1) * tw) + ' ' + f1(y + h * 0.82) + 'Z';
      A.path(d, p);
      A.box(x, y + h * 0.86, w, h * 0.08, p2 || p);
      A.box(x, y + h * 0.06, w, h * 0.06, p2 || p);
    } else if (id === 'phulkari') {
      n = Math.max(6, Math.round(w / h));
      var pw = w / n;
      for (i = 0; i < n; i++) {
        var pcx = x + i * pw + pw / 2, pcy = y + h / 2;
        A.path('M' + f1(pcx) + ' ' + f1(y + h * 0.08) + 'L' + f1(pcx + pw * 0.46) + ' ' + f1(pcy) + 'L' + f1(pcx) + ' ' + f1(y + h * 0.92) + 'L' + f1(pcx - pw * 0.46) + ' ' + f1(pcy) + 'Z', i % 2 ? p : (p2 || p));
        A.path('M' + f1(pcx) + ' ' + f1(y + h * 0.3) + 'L' + f1(pcx + pw * 0.2) + ' ' + f1(pcy) + 'L' + f1(pcx) + ' ' + f1(y + h * 0.7) + 'L' + f1(pcx - pw * 0.2) + ' ' + f1(pcy) + 'Z', i % 2 ? (p2 || p) : p);
      }
    } else if (id === 'arches') {
      n = Math.max(5, Math.round(w / (h * 0.9)));
      var aw = w / n;
      for (i = 0; i < n; i++) {
        var ax = x + i * aw + aw * 0.14, awi = aw * 0.72;
        d += 'M' + f1(ax) + ' ' + f1(y + h * 0.9) + 'L' + f1(ax) + ' ' + f1(y + h * 0.2 + awi / 2) + 'A' + f1(awi / 2) + ' ' + f1(awi / 2) + ' 0 0 1 ' + f1(ax + awi) + ' ' + f1(y + h * 0.2 + awi / 2) + 'L' + f1(ax + awi) + ' ' + f1(y + h * 0.9);
      }
      A.path(d, p, lw);
      A.rule(x, y + h * 0.94, x + w, y + h * 0.94, p, lw * 1.4);
    } else if (id === 'girih') {
      n = Math.max(5, Math.round(w / h));
      var gw = w / n;
      for (i = 0; i < n; i++) { A.path(star(x + i * gw + gw / 2, y + h / 2, h * 0.42, h * 0.3, 8, -Math.PI / 2), i % 2 ? (p2 || p) : p, lw); A.circle(x + i * gw + gw / 2, y + h / 2, h * 0.08, p); }
      A.rule(x, y + h * 0.04, x + w, y + h * 0.04, p, lw);
      A.rule(x, y + h * 0.96, x + w, y + h * 0.96, p, lw);
    } else if (id === 'fret' || id === 'meander') {
      A.meander(x, y + h * 0.12, w, h * 0.76, p, lw * 1.3);
    } else if (id === 'lotusrow') {
      n = Math.max(5, Math.round(w / (h * 1.2)));
      var lw2 = w / n;
      for (i = 0; i < n; i++) { var lx = x + i * lw2 + lw2 / 2; A.path(petal(lx, y + h * 0.85, h * 0.7, h * 0.18, -Math.PI / 2) + petal(lx, y + h * 0.85, h * 0.55, h * 0.14, -Math.PI / 2 - 0.6) + petal(lx, y + h * 0.85, h * 0.55, h * 0.14, -Math.PI / 2 + 0.6), i % 2 ? (p2 || p) : p); }
      A.rule(x, y + h * 0.9, x + w, y + h * 0.9, p, lw);
    } else if (id === 'chalk') {
      n = Math.max(5, Math.round(w / (h * 1.4)));
      var cw = w / n;
      for (i = 0; i < n; i++) { var cxx = x + i * cw + cw / 2; if (i % 2) A.path(fishPath(cxx, y + h / 2, h * 0.8, i % 4 === 1 ? 1 : -1), p); else for (var q = 0; q < 6; q++) A.path(petal(cxx, y + h / 2, h * 0.32, h * 0.1, Math.PI * q / 3), p2 || p); }
      A.beads(x, y + h * 0.06, x + w, y + h * 0.06, p, lw * 0.9, h * 0.16);
      A.beads(x, y + h * 0.94, x + w, y + h * 0.94, p, lw * 0.9, h * 0.16);
    } else if (id === 'asooke') {
      /* Aso-oke strip weave: narrow strips of stripes in turn. */
      n = Math.max(8, Math.round(w / (h * 0.5)));
      var stw = w / n, cols = [p, p2 || p, p3 || p, p2 || p];
      for (i = 0; i < n; i++) {
        A.box(x + i * stw, y, stw, h, cols[i % cols.length], { opacity: 0.92 });
        for (var j = 1; j < 4; j++) A.box(x + i * stw, y + h * j / 4 - h * 0.02, stw, h * 0.04, p, { opacity: 0.7 });
      }
    } else if (id === 'rules') {
      A.rule(x, y + h * 0.35, x + w, y + h * 0.35, p, lw * 1.5);
      A.rule(x, y + h * 0.6, x + w, y + h * 0.6, p, lw * 0.6);
    } else {
      A.waves(x, y + h * 0.15, w, h * 0.7, p, Math.max(0.6, lw * 0.4), { lines: 5 });
    }
  }

  /* ---------- Looks ---------- */
  var STYLES = [
    { id: 'gilded', name: 'Gilded ivory', group: 'luxury', hint: 'Ivory card, foil names, an engraved double frame and the tradition’s emblem.' },
    { id: 'noir', name: 'Noir and foil', group: 'luxury', hint: 'A deep ground with metallic foil type and fine corners.' },
    { id: 'jewel', name: 'Jewel tone', group: 'luxury', hint: 'The tradition’s jewel colour, foil borders of its own pattern.' },
    { id: 'heritage', name: 'Heritage', group: 'classic', hint: 'The tradition’s border pattern in full colour on a warm ground.' },
    { id: 'botanical', name: 'Botanical', group: 'classic', hint: 'Soft washes and sprigs in the tradition’s colours, script names.' },
    { id: 'arch', name: 'Arch', group: 'classic', hint: 'The words framed in an arch: round, or pointed for Islamic designs.' },
    { id: 'pastel', name: 'Pastel card', group: 'classic', hint: 'A soft tinted ground with a white card inside.' },
    { id: 'modern', name: 'Modern', group: 'modern', hint: 'Left aligned, large serif names and a colour edge.' },
    { id: 'minimal', name: 'Minimal', group: 'modern', hint: 'White, hairlines and spaced capitals.' },
    { id: 'photo', name: 'Photo', group: 'modern', hint: 'Your photo full bleed with the words over a soft shade.' }
  ];
  var FONTS = {
    gilded: { names: 'Pinyon Script', nw: 400, head: 'Cormorant Garamond', hw: 600, body: 'Cormorant Garamond', bw: 500, label: 'Cinzel', lw: 600, nameK: 1.15 },
    noir: { names: 'Bodoni Moda', nw: 400, head: 'Bodoni Moda', hw: 400, body: 'Cormorant Garamond', bw: 500, label: 'Montserrat', lw: 600, caps: true, nameK: 0.7 },
    jewel: { names: 'Great Vibes', nw: 400, head: 'Cinzel', hw: 600, body: 'Cormorant Garamond', bw: 500, label: 'Cinzel', lw: 600, nameK: 1.1 },
    heritage: { names: 'Yeseva One', nw: 400, head: 'Yeseva One', hw: 400, body: 'Lora', bw: 400, label: 'Marcellus', lw: 400, nameK: 0.8 },
    botanical: { names: 'Parisienne', nw: 400, head: 'Cormorant Garamond', hw: 600, body: 'Cormorant Garamond', bw: 500, label: 'Montserrat', lw: 600, nameK: 1.1 },
    arch: { names: 'Playfair Display', nw: 400, ni: true, head: 'Playfair Display', hw: 400, body: 'Lora', bw: 400, label: 'Montserrat', lw: 600, nameK: 0.82 },
    pastel: { names: 'Alex Brush', nw: 400, head: 'Prata', hw: 400, body: 'Lora', bw: 400, label: 'Montserrat', lw: 600, nameK: 1.12 },
    modern: { names: 'Fraunces', nw: 400, head: 'Fraunces', hw: 600, body: 'DM Sans', bw: 400, label: 'DM Sans', lw: 700, nameK: 0.84, left: true },
    minimal: { names: 'Italiana', nw: 400, head: 'Italiana', hw: 400, body: 'Jost', bw: 400, label: 'Jost', lw: 500, caps: true, nameK: 0.66 },
    photo: { names: 'Great Vibes', nw: 400, head: 'Cormorant Garamond', hw: 600, body: 'Montserrat', bw: 500, label: 'Montserrat', lw: 600, nameK: 1.05 }
  };

  function register() {
    M.register({
      id: 'weddingsuite',
      name: 'Wedding suite',
      category: 'Events',
      summary: 'Every event of your wedding as a matching set, in your tradition: invitations, RSVP, menu, signs.',
      keywords: ['wedding', 'invitation', 'suite', 'mehndi', 'haldi', 'sangeet', 'nikah', 'walima', 'anand karaj', 'chuppah', 'tea ceremony', 'save the date', 'rsvp', 'reception', 'shaadi', 'shadi card', 'lagan', 'muhurtham'],
      maxPages: 16,
      sizes: [
        'portrait',
        'story',
        { id: 'card5x7', name: 'Print 5×7', w: 1500, h: 2100, print: { paper: '5x7', w: 127, h: 177.8, dpi: 300 } }
      ],
      inputs: [
        { key: 'tradition', label: 'Tradition', type: 'choice', default: 'christian', help: 'ws-tradition', options: TRAD_IDS.map(function (id) { return { id: id, name: TRAD[id].name }; }), hint: 'Sets the events, the wording and the motifs. You can change every word.' },
        { key: 'p1', label: 'Partner 1', type: 'text', required: true, max: 40, placeholder: 'Asha', help: 'ws-names' },
        { key: 'p2', label: 'Partner 2', type: 'text', required: true, max: 40, placeholder: 'Rohan', help: 'ws-names' },
        { key: 'p1line', label: 'Line under partner 1', type: 'text', max: 80, placeholder: 'Family line, e.g. daughter of Meera and Raj Sharma', help: 'ws-family' },
        { key: 'p2line', label: 'Line under partner 2', type: 'text', max: 80, placeholder: 'Family line, e.g. son of Lakshmi and Arun Iyer', help: 'ws-family' },
        { key: 'date', label: 'Wedding day', type: 'date', help: 'ws-date', hint: 'Other events are counted from this day until you set their own dates.' },
        { key: 'time', label: 'Ceremony time', type: 'text', max: 30, placeholder: '4 pm', help: 'ws-date' },
        { key: 'venue', label: 'Venue', type: 'text', max: 70, placeholder: 'The Banyan Courtyard', help: 'ws-venue' },
        { key: 'address', label: 'Town or address', type: 'text', max: 100, placeholder: '12 Lake Road, Udaipur', help: 'ws-venue' },
        { key: 'events', label: 'Events', type: 'list', columns: ['Event', 'Date (YYYY-MM-DD)', 'Time', 'Venue'], max: 10, cellMax: 60, fold: 'Events', help: 'ws-events',
          hint: 'Leave empty for the tradition’s usual events. A blank date, time or venue uses the wedding day’s.' },
        { key: 'savedate', label: 'Save the date', type: 'toggle', default: true, fold: 'Pages in the set', help: 'ws-pages', hint: 'Add a save the date' },
        { key: 'rsvpcard', label: 'RSVP card', type: 'toggle', default: true, fold: 'Pages in the set', help: 'ws-pages', hint: 'Add an RSVP card' },
        { key: 'menu', label: 'Menu', type: 'toggle', default: false, fold: 'Pages in the set', help: 'ws-pages', hint: 'Add a menu' },
        { key: 'menuItems', label: 'Menu items', type: 'list', max: 10, cellMax: 80, fold: 'Pages in the set', help: 'ws-menu', placeholder: 'Dish — a short note', hint: 'Leave empty for a sample menu in the tradition’s kitchen.' },
        { key: 'welcome', label: 'Welcome sign', type: 'toggle', default: false, fold: 'Pages in the set', help: 'ws-pages', hint: 'Add a welcome sign' },
        { key: 'thanks', label: 'Thank-you card', type: 'toggle', default: false, fold: 'Pages in the set', help: 'ws-pages', hint: 'Add a thank-you card' },
        { key: 'rsvpVia', label: 'Guests reply by', type: 'choice', default: 'whatsapp', fold: 'RSVP', help: 'ws-rsvp-via', options: [{ id: 'whatsapp', name: 'WhatsApp' }, { id: 'sms', name: 'Text message' }, { id: 'link', name: 'A link' }, { id: 'calendar', name: 'Calendar only' }, { id: 'none', name: 'Card to write on' }] },
        { key: 'phone', label: 'Number for replies', type: 'text', max: 24, placeholder: '+91 98765 43210', fold: 'RSVP', help: 'ws-phone', pattern: M.rsvp ? M.rsvp.PHONE_RE : '^\\+?[0-9 ().-]{6,22}$', patternHint: 'A phone number with the country code, like +91 98765 43210.', worst: '+44 (0) 7700 900 123', hint: 'With the country code. Guests’ replies come to this number; it is printed on the RSVP card.' },
        { key: 'link', label: 'Reply link', type: 'text', max: 300, placeholder: 'https://…', fold: 'RSVP', help: 'ws-link', hint: 'Only for “A link”: your own form or page. Nothing is looked up.' },
        { key: 'rsvpBy', label: 'Reply by', type: 'date', fold: 'RSVP', help: 'ws-rsvp-by' },
        { key: 'calendar', label: 'Calendar code', type: 'toggle', default: true, fold: 'RSVP', help: 'ws-calendar', hint: 'Add an “Add to calendar” code to the RSVP card' },
        { key: 'mapKind', label: 'Directions code', type: 'choice', default: 'web', fold: 'RSVP', help: 'ws-map', options: [{ id: 'none', name: 'None' }].concat(M.rsvp ? M.rsvp.MAPS : [{ id: 'web', name: 'Any phone (web map)' }, { id: 'osm', name: 'OpenStreetMap' }, { id: 'geo', name: 'Map app (geo:)' }]) },
        { key: 'wording', label: 'Wording', type: 'choice', default: 'formal', fold: 'Wording and language', help: 'ws-wording', options: [{ id: 'formal', name: 'Traditional' }, { id: 'warm', name: 'Warm' }, { id: 'modern', name: 'Modern' }] },
        { key: 'hosts', label: 'Line above the names', type: 'text', max: 90, placeholder: 'From the tradition', fold: 'Wording and language', help: 'ws-hosts' },
        { key: 'line', label: 'Invitation line', type: 'text', max: 110, placeholder: 'From the tradition', fold: 'Wording and language', help: 'ws-line' },
        { key: 'lang', label: 'Second language line', type: 'choice', default: 'auto', fold: 'Wording and language', help: 'ws-lang',
          options: [{ id: 'auto', name: 'The tradition’s own' }, { id: 'none', name: 'None' }].concat(Object.keys(LANGS).map(function (k) { return { id: k, name: LANGS[k].name }; })) },
        { key: 'localNames', label: 'Names in another script', type: 'text', max: 60, placeholder: 'आशा और रोहन', fold: 'Wording and language', help: 'ws-local-names' },
        { key: 'invocation', label: 'Invocation', type: 'toggle', default: false, fold: 'Wording and language', help: 'ws-invocation', hint: 'Add the tradition’s opening line (for example the bismillah or ॥ श्री गणेशाय नमः ॥)' },
        { key: 'hebrewDate', label: 'Hebrew date', type: 'choice', default: 'day', fold: 'Wording and language', help: 'ws-hebrew-date', options: [{ id: 'off', name: 'Off' }, { id: 'day', name: 'Daytime' }, { id: 'evening', name: 'After sunset' }], hint: 'Jewish suites only. After sunset the Hebrew date is the next day’s.' },
        { key: 'dress', label: 'Dress code', type: 'text', max: 60, placeholder: 'Black tie', fold: 'Wording and language', help: 'ws-dress' },
        { key: 'sponsors', label: 'Sponsors or witnesses', type: 'text', max: 80, placeholder: 'Koumbaros: Nikos Pappas', fold: 'Wording and language', help: 'ws-sponsors' },
        { key: 'note', label: 'Note', type: 'longtext', max: 160, maxLines: 3, placeholder: 'Your presence is our blessing', fold: 'Wording and language', help: 'ws-note' },
        { key: 'photo', label: 'Photo', type: 'photo', fold: 'Photo and colour', help: 'ws-photo' },
        { key: 'accent', label: 'Colour', type: 'color', fold: 'Photo and colour', help: 'ws-accent' }
      ],
      styles: STYLES,
      sample: { values: {
        tradition: 'hindu-north', p1: 'Ananya', p2: 'Rohan', p1line: 'daughter of Meera and Raj Sharma', p2line: 'son of Lakshmi and Arun Iyer',
        date: '2027-02-14', time: '8 pm', venue: 'The Banyan Courtyard', address: 'Lake Road, Udaipur', phone: '+91 98765 43210', rsvpBy: '2027-01-15',
        savedate: true, rsvpcard: true, photo: 'stock:wedding#3'
      } },
      ui: function (F, api) {
        var off = [];
        /* "Edit the events": the tradition's events with real dates, ready to change. Changing tradition replaces a list
           that is still exactly the old tradition's. */
        var box = document.createElement('div');
        box.className = 'mk-field mk-ws-events';
        box.setAttribute('data-le-help', 'ws-edit-events');
        box.innerHTML = '<button type="button" class="btn btn-sm">Edit this tradition’s events</button><small class="mk-hint">Fills the Events list with the usual events and dates, so you can change them.</small>';
        box.querySelector('button').onclick = function () { F.values.events = defaultRows(F.values.tradition || 'christian', F.values.date); api.refresh(); };
        F.form.parentNode.insertBefore(box, F.form);
        var last = F.values.tradition || 'christian';
        function onChange() {
          var now = F.values.tradition || 'christian';
          if (now === last) return;
          var was = JSON.stringify(defaultRows(last, F.values.date));
          if (F.values.events && JSON.stringify(F.values.events) === was) { F.values.events = defaultRows(now, F.values.date); last = now; api.refresh(); return; }
          last = now;
        }
        F.form.addEventListener('change', onChange);
        F.form.addEventListener('click', function () { setTimeout(onChange, 0); });
        if (M.rsvp) off.push(M.rsvp.formUi(function (v) {
          var tr = TRAD[v.tradition] || TRAD.christian;
          return eventsOf(v, tr).map(function (e) { return { title: e.name + ' · ' + (v.p1 || 'Partner 1') + ' & ' + (v.p2 || 'Partner 2'), date: e.date, time: e.time, place: [e.venue, v.address].filter(Boolean).join(', '), note: e.line }; });
        }, function (v) { return { via: v.rsvpVia || 'whatsapp', phone: v.phone, link: v.link, text: replyFor(v) }; })(F, api));
        return function () { box.remove(); F.form.removeEventListener('change', onChange); off.forEach(function (fn) { if (typeof fn === 'function') fn(); }); };
      },
      build: build
    });
  }

  function couple(v) { return (v.p1 || 'Partner 1') + ' & ' + (v.p2 || 'Partner 2'); }
  function replyFor(v, when) {
    var tr = TRAD[v.tradition] || TRAD.christian;
    var d = v.date ? M.date.format(v.date, 'D MMMM YYYY') : '';
    return M.rsvp.replyText({ title: couple(v) + ' · ' + (tr.ev.filter(function (e) { return e[4] && e[4].m; })[0] || ['Wedding'])[0], when: when || d });
  }

  /* ---------- Build ---------- */
  function build(v, env) {
    var C = env.color, X = M.luxe, R = M.rsvp, style = env.style;
    var tr = TRAD[v.tradition] || TRAD.christian, trId = TRAD[v.tradition] ? v.tradition : 'christian';
    var P = Object.assign({}, tr.pal);
    if (v.accent) { P.accent = v.accent; if (C.isDark(v.accent)) P.jewel = v.accent; }
    var F = FONTS[style] || FONTS.gilded;
    var words = v.wording === 'warm' ? WARM : v.wording === 'modern' ? MODERN : tr.w;
    var hostsLine = v.hosts != null && v.hosts !== '' ? v.hosts : words.hosts;
    var inviteLine = v.line != null && v.line !== '' ? v.line : words.line;
    var langId = v.lang === 'auto' || !v.lang ? tr.lang : v.lang === 'none' ? '' : v.lang;
    var lang = langId && LANGS[langId] ? { font: LANGS[langId].font, text: langId === 'pa' && trId === 'sikh' ? LANGS.pa.sikh : LANGS[langId].text, lh: LANGS[langId].lh || 1.35 } : null;
    var inv = v.invocation && tr.inv ? tr.inv : null;
    var evs = eventsOf(v, tr);
    var printSize = !!(env.size && env.size.print);
    var names = couple(v);

    /* The look for one page of W × H: the ground, the decoration and the text box. */
    function look(W, H, kind) {
      var u = Math.min(W, H) / 100, tall = H / W > 1.5;
      var top = tall ? Math.max(20 * u, 220 / 1080 * W) : 9 * u, bottom = tall ? Math.max(26 * u, 280 / 1080 * W) : 9 * u, side = 11 * u;
      var A = new X.Art(W, H, env.random), L = [], o = { u: u, W: W, H: H, layers: L, align: 'center' };
      var light = P.light, dark = P.dark, jewel = P.jewel;
      o.fonts = F;
      o.motifPaint = P.accent; o.motif2 = P.p2;
      if (style === 'gilded') {
        o.bg = light; o.under = light;
        o.ink = C.ensure(P.ink, light, 7); o.muted = C.ensure(C.mix(P.ink, light, 0.25), light, 4.6); o.acc = C.ensure(P.accent, light, 4.6);
        o.namesFill = X.foilFill(C, P.foil, light); o.motifPaint = P.foil; o.motif2 = P.foil;
        A.frame(4 * u, 4 * u, W - 8 * u, H - 8 * u, P.foil, Math.max(1.5, 0.32 * u));
        A.frame(5.6 * u, 5.6 * u, W - 11.2 * u, H - 11.2 * u, P.foil, Math.max(1, 0.12 * u));
        A.filigree(5.6 * u, 5.6 * u, W - 11.2 * u, H - 11.2 * u, 8 * u, P.foil, Math.max(1, 0.14 * u));
        A.grain(0, 0, W, H, 0.05);
      } else if (style === 'noir') {
        var mid = C.mix(dark, jewel, 0.4);
        o.bg = { type: 'gradient', kind: 'linear', angle: 160, colors: [dark, mid] }; o.under = mid;
        o.ink = C.ensure('#F6F1E7', mid, 7); o.muted = C.ensure('#D9D2C3', mid, 4.6); o.acc = C.ensure(X.foilTone(P.foil) || P.accent, mid, 4.6);
        o.namesFill = X.foilFill(C, P.foil, mid); o.motifPaint = P.foil; o.motif2 = P.foil;
        A.frame(5 * u, 5 * u, W - 10 * u, H - 10 * u, P.foil, Math.max(1, 0.14 * u));
        A.deco(5 * u, 5 * u, W - 10 * u, H - 10 * u, 6 * u, P.foil, Math.max(1, 0.16 * u));
        A.grain(0, 0, W, H, 0.07, true);
      } else if (style === 'jewel') {
        var lift = C.mix(jewel, '#FFFFFF', 0.12);
        o.bg = { type: 'gradient', kind: 'radial', colors: [lift, jewel] }; o.under = lift;
        o.ink = C.ensure('#FBF3E2', lift, 7); o.muted = C.ensure('#EADFC8', lift, 4.6); o.acc = C.ensure(X.foilTone(P.foil) || '#E9D08F', lift, 4.6);
        o.namesFill = X.foilFill(C, P.foil, lift); o.motifPaint = P.foil; o.motif2 = P.foil;
        var bh = 6.4 * u;
        band(A, tr.band, 0, 3 * u, W, bh, P.foil, P.foil, P.foil, Math.max(1, 0.18 * u));
        band(A, tr.band, 0, H - 3 * u - bh, W, bh, P.foil, P.foil, P.foil, Math.max(1, 0.18 * u));
        A.frame(5 * u, 3 * u + bh + 2 * u, W - 10 * u, H - 2 * (3 * u + bh + 2 * u), P.foil, Math.max(1, 0.12 * u));
        if (!tall) { top = Math.max(top, 3 * u + bh + 6 * u); bottom = Math.max(bottom, 3 * u + bh + 6 * u); }
      } else if (style === 'heritage') {
        o.bg = P.tint; o.under = P.tint;
        o.ink = C.ensure(P.ink, P.tint, 7); o.muted = C.ensure(C.mix(P.ink, P.tint, 0.2), P.tint, 4.6); o.acc = C.ensure(P.jewel, P.tint, 4.6);
        o.namesColor = C.ensure(P.jewel, P.tint, 4.6); o.motifPaint = P.jewel; o.motif2 = P.accent;
        var hb = 7.5 * u;
        A.box(0, 0, W, hb + 2 * u, P.jewel);
        band(A, tr.band, 0, u, W, hb, P.accent, P.p2, P.p3 || P.light, Math.max(1, 0.2 * u));
        A.box(0, H - hb - 2 * u, W, hb + 2 * u, P.jewel);
        band(A, tr.band, 0, H - hb - u, W, hb, P.accent, P.p2, P.p3 || P.light, Math.max(1, 0.2 * u));
        if (!tall) { top = Math.max(top, hb + 7 * u); bottom = Math.max(bottom, hb + 7 * u); }
      } else if (style === 'botanical') {
        o.bg = light; o.under = light;
        o.ink = C.ensure(P.ink, light, 7); o.muted = C.ensure(C.mix(P.ink, light, 0.25), light, 4.6); o.acc = C.ensure(P.jewel, light, 4.6);
        o.namesColor = C.ensure(P.ink, light, 7); o.motifPaint = C.ensure(P.jewel, light, 3); o.motif2 = P.p2;
        A.blob(-2 * u, 4 * u, 26 * u, P.tint, 0.9); A.blob(10 * u, -4 * u, 18 * u, C.mix(P.p2, light, 0.55), 0.6);
        A.blob(W + 2 * u, H - 4 * u, 28 * u, P.tint, 0.9); A.blob(W - 12 * u, H + 4 * u, 18 * u, C.mix(P.p2, light, 0.55), 0.6);
        A.sprig(3 * u, 22 * u, 30 * u, -1.1, C.mix(P.p2, P.ink, 0.25), Math.max(1, 0.18 * u), { leaves: 7, bend: 0.4, opacity: 0.85 });
        A.sprig(W - 3 * u, H - 22 * u, 30 * u, Math.PI * 0.6 + 1.3, C.mix(P.p2, P.ink, 0.25), Math.max(1, 0.18 * u), { leaves: 7, bend: 0.4, opacity: 0.85 });
        A.sprig(W - 6 * u, 3 * u, 18 * u, 2.3, C.mix(P.accent, light, 0.3), Math.max(1, 0.14 * u), { leaves: 5, opacity: 0.8 });
      } else if (style === 'arch') {
        o.bg = P.tint; o.under = light;
        o.ink = C.ensure(P.ink, light, 7); o.muted = C.ensure(C.mix(P.ink, light, 0.25), light, 4.6); o.acc = C.ensure(P.jewel, light, 4.6);
        o.namesColor = C.ensure(P.jewel, light, 4.6); o.motifPaint = C.ensure(P.accent, light, 2.5);
        var ax = 8 * u, aw = W - 16 * u, ay = tall ? top - 6 * u : 6 * u, ah = H - ay - (tall ? bottom - 6 * u : 6 * u), rr = aw / 2;
        var shape = tr.arch === 'ogee'
          ? 'M' + f1(ax) + ' ' + f1(ay + ah) + 'L' + f1(ax) + ' ' + f1(ay + rr) + 'C' + f1(ax) + ' ' + f1(ay + rr * 0.35) + ' ' + f1(ax + rr * 0.75) + ' ' + f1(ay + rr * 0.3) + ' ' + f1(ax + rr) + ' ' + f1(ay) +
            'C' + f1(ax + rr * 1.25) + ' ' + f1(ay + rr * 0.3) + ' ' + f1(ax + aw) + ' ' + f1(ay + rr * 0.35) + ' ' + f1(ax + aw) + ' ' + f1(ay + rr) + 'L' + f1(ax + aw) + ' ' + f1(ay + ah) + 'Z'
          : 'M' + f1(ax) + ' ' + f1(ay + ah) + 'L' + f1(ax) + ' ' + f1(ay + rr) + 'A' + f1(rr) + ' ' + f1(rr) + ' 0 0 1 ' + f1(ax + aw) + ' ' + f1(ay + rr) + 'L' + f1(ax + aw) + ' ' + f1(ay + ah) + 'Z';
        A.path(shape, light);
        A.path(shape, C.ensure(P.accent, light, 2), Math.max(1.2, 0.22 * u));
        L.push({ archPanel: true });
        var inner = Math.min(H * 0.18, rr * 0.55);
        top = Math.max(top, ay + inner); bottom = Math.max(bottom, H - ay - ah + 6 * u); side = 14 * u;
        o.arch = { x: ax, y: ay, w: aw, h: ah, r: rr };
      } else if (style === 'pastel') {
        var pg = C.mix(P.tint, '#FFFFFF', 0.25);
        o.bg = pg; o.under = '#FFFFFF';
        o.ink = C.ensure(P.ink, '#FFFFFF', 7); o.muted = C.ensure(C.mix(P.ink, '#FFFFFF', 0.25), '#FFFFFF', 4.6); o.acc = C.ensure(P.jewel, '#FFFFFF', 4.6);
        o.namesColor = C.ensure(P.jewel, '#FFFFFF', 4.6); o.motifPaint = C.ensure(P.accent, '#FFFFFF', 2.5);
        A.blob(W * 0.1, H * 0.06, 24 * u, C.mix(P.p2, pg, 0.6), 0.7); A.blob(W * 0.92, H * 0.95, 26 * u, C.mix(P.p2, pg, 0.6), 0.7);
        o.card = { x: 6 * u, y: tall ? top - 8 * u : 6 * u, w: W - 12 * u, h: H - (tall ? top - 8 * u + bottom - 8 * u : 12 * u) };
        if (!tall) { top = Math.max(top, 13 * u); bottom = Math.max(bottom, 13 * u); }
      } else if (style === 'modern') {
        o.bg = light; o.under = light; o.align = 'left';
        o.ink = C.ensure(P.ink, light, 7); o.muted = C.ensure(C.mix(P.ink, light, 0.3), light, 4.6); o.acc = C.ensure(P.jewel, light, 4.6);
        o.namesColor = C.ensure(P.ink, light, 7); o.motifPaint = C.ensure(P.accent, light, 2.5);
        A.box(0, 0, 3 * u, H, P.jewel);
        band(A, tr.band, 3 * u, H - (tall ? bottom - 10 * u : 8 * u), W - 3 * u, 4.2 * u, C.ensure(P.accent, light, 2), C.ensure(P.p2, light, 2), P.p3 || P.jewel, Math.max(1, 0.16 * u));
        side = 10 * u;
        if (!tall) bottom = Math.max(bottom, 14 * u);
      } else if (style === 'minimal') {
        o.bg = '#FFFFFF'; o.under = '#FFFFFF';
        o.ink = C.ensure(P.ink, '#FFFFFF', 7); o.muted = C.ensure(C.mix(P.ink, '#FFFFFF', 0.35), '#FFFFFF', 4.6); o.acc = C.ensure(P.jewel, '#FFFFFF', 4.6);
        o.namesColor = C.ensure(P.ink, '#FFFFFF', 7); o.motifPaint = C.ensure(P.accent, '#FFFFFF', 2.2);
        A.frame(5 * u, 5 * u, W - 10 * u, H - 10 * u, C.mix(P.ink, '#FFFFFF', 0.7), Math.max(1, 0.1 * u));
      } else {
        /* photo */
        o.bg = dark; o.under = C.mix(dark, '#000000', 0.2); o.photoFull = true;
        o.ink = '#FFFFFF'; o.muted = C.ensure('#EDE6DA', o.under, 4.6); o.acc = C.ensure(C.mix(X.foilTone(P.foil) || P.accent, '#FFFFFF', 0.25), o.under, 4.6);
        o.namesColor = '#FFFFFF'; o.motifPaint = C.ensure(C.mix(X.foilTone(P.foil) || P.accent, '#FFFFFF', 0.2), o.under, 3); o.motif2 = o.motifPaint;
      }
      if (F.left) o.align = 'left';
      o.art = A;
      if (o.photoFull) top = Math.max(top, H * 0.3);
      o.box = { x: side, y: top, w: W - 2 * side, h: H - top - bottom };
      return o;
    }
    /* The page from a look: background, photo and decoration, then the words. */
    function compose(o, items, extra) {
      var W = o.W, H = o.H, u = o.u;
      var page = env.page(o.bg, { w: W, h: H, print: o.print });
      var L = [];
      if (o.photoFull) {
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add your photo' }));
        L.push(env.rect({ id: 'shade', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 90, colors: [C.rgba(P.dark, 0.12), C.rgba(P.dark, 0.5), C.rgba(P.dark, 0.84), C.rgba(P.dark, 0.93)] } }));
      }
      if (o.card) L.push(env.rect({ id: 'card', name: 'Card', x: o.card.x, y: o.card.y, w: o.card.w, h: o.card.h, fill: '#FFFFFF', radius: 2.4 * u, stroke: { width: Math.max(1, 0.14 * u), color: C.mix(P.p2, '#FFFFFF', 0.4) } }));
      var art = X.layer(env, o.art, 'border', 'Border');
      if (art) L.push(art);
      if (o.arch) L.push(env.rect({ id: 'arch-panel', name: 'Arch panel', x: o.box.x, y: o.box.y, w: o.box.w, h: o.box.h, fill: { type: 'none' } }));
      (extra || []).forEach(function (l) { L.push(l); });
      L = L.concat(flow(o, items));
      page.layers = L.filter(function (l) { return l && !l.archPanel; });
      return page;
    }
    /* Words and emblems stacked top to bottom, scaled down together until they fit the look's box, then centred. */
    function flow(o, items) {
      var box = o.box, res = null, s = 1;
      function run(sc) {
        var y = 0, out = [];
        items.forEach(function (it) {
          if (!it) return;
          var r = it(y, sc, o);
          if (!r) return;
          r.layers.forEach(function (l) { out.push(l); });
          y += r.h;
        });
        return { layers: out, h: y };
      }
      res = run(s);
      /* Room to spare (a story, a sign): grow everything together, up to about half again. */
      if (res.h < box.h * 0.72) { s = Math.min(1.5, Math.sqrt(box.h * 0.82 / Math.max(1, res.h))); res = run(s); }
      /* Too tall: jump by the square root of the overshoot (text height falls faster than the scale), then step. */
      if (res.h > box.h) { s = Math.max(0.36, s * Math.max(0.55, Math.sqrt(box.h / res.h) * 0.98)); res = run(s); }
      for (var i = 0; i < 14; i++) { if (res.h <= box.h || s < 0.36) break; s *= 0.94; res = run(s); }
      if (res.h > box.h + 2) env.warn('input', 'This page holds less than you typed. Shorten the longest lines, or choose the taller size.', 'note');
      var oy = box.y + Math.max(0, (box.h - res.h) / 2);
      res.layers.forEach(function (l) { l.y += oy; });
      return res.layers;
    }
    /* Item makers. Sizes are in u (a hundredth of the short side). */
    function T(id, name, text, k, opt, gap) {
      if (!text) return null;
      return function (y, s, o) {
        var u = o.u, box = o.box;
        var spec = Object.assign({ id: id, name: name, text: text, x: box.x, y: y, w: box.w, size: k * u * s, min: Math.min(k * u * s, 1.5 * u), maxLines: 3, align: o.align, balance: o.align === 'center', color: o.ink, font: o.fonts.body, weight: o.fonts.bw }, opt(o) || {});
        if (spec.size < spec.min) spec.min = spec.size;
        var l = env.text(spec);
        return { layers: [l], h: l.h + (gap || 0) * u * s };
      };
    }
    function label(id, name, text, k, gap, color) {
      return T(id, name, text, k, function (o) { return { font: o.fonts.label, weight: o.fonts.lw, uppercase: true, tracking: 0.16, color: color ? color(o) : o.acc, maxLines: 2 }; }, gap);
    }
    function script(id, name, text, font, k, gap, lh) {
      if (!text) return null;
      return T(id, name, bidi(text), k, function (o) { return { font: font, weight: 400, lineHeight: lh || 1.4, color: o.acc, maxLines: 2 }; }, gap);
    }
    function emblem(k, gap) {
      return function (y, s, o) {
        var u = o.u, d = k * u * s;
        if (tr.motif === 'xi') {
          var ring = new X.Art(d, d, env.random);
          ring.circle(d / 2, d / 2, d * 0.47, o.motifPaint, Math.max(1, d * 0.02));
          ring.circle(d / 2, d / 2, d * 0.42, o.motifPaint, Math.max(1, d * 0.008));
          var x0 = o.align === 'left' ? o.box.x : o.box.x + (o.box.w - d) / 2;
          var rl = env.svg({ id: 'emblem-ring', name: 'Emblem', x: x0, y: y, w: d, h: d, markup: ring.markup() });
          var xi = env.text({ id: 'emblem', name: 'Double happiness', text: '囍', x: x0, y: y + d * 0.16, w: d, h: d * 0.7, size: d * 0.56, min: d * 0.3, font: 'Noto Sans SC', weight: 700, align: 'center', valign: 'middle', color: o.namesColor && !o.namesFill ? o.namesColor : o.acc, fill: o.namesFill || undefined, maxLines: 1 });
          return { layers: [rl, xi], h: d + (gap || 0) * u * s };
        }
        var A = new X.Art(d, d, env.random);
        motif(A, tr.motif, d / 2, d / 2, d * 0.92, o.motifPaint, o.motif2, Math.max(1, d * 0.014));
        var l = env.svg({ id: 'emblem', name: 'Emblem', x: o.align === 'left' ? o.box.x : o.box.x + (o.box.w - d) / 2, y: y, w: d, h: d, markup: A.markup() });
        return { layers: [l], h: d + (gap || 0) * u * s };
      };
    }
    function divider(gap) {
      return function (y, s, o) {
        var u = o.u, w = Math.min(o.box.w, 30 * u), h = 2.4 * u;
        var A = new X.Art(w, h, env.random);
        if (o.align === 'left') A.rule(0, h / 2, w * 0.5, h / 2, o.namesFill ? P.foil : o.acc, Math.max(1, 0.2 * u));
        else A.divider(w / 2, h / 2, w, o.namesFill ? P.foil : o.acc, Math.max(1, 0.14 * u), 0.8 * u);
        return { layers: [env.svg({ id: 'divider', name: 'Divider', x: o.align === 'left' ? o.box.x : o.box.x + (o.box.w - w) / 2, y: y, w: w, h: h, markup: A.markup() })], h: h + (gap || 0) * u * s };
      };
    }
    function photoItem(k, gap) {
      if (!v.photo || style === 'photo') return null;
      return function (y, s, o) {
        var u = o.u, h = k * u * s, w = style === 'arch' || style === 'modern' ? h * 0.8 : h;
        var x = o.align === 'left' ? o.box.x : o.box.x + (o.box.w - w) / 2;
        var spec = { id: 'photo', name: 'Photo', src: v.photo, x: x, y: y, w: w, h: h, label: 'Add your photo' };
        if (style === 'arch') spec.maskPath = 'M0 ' + h + 'L0 ' + (w / 2) + 'A' + (w / 2) + ' ' + (w / 2) + ' 0 0 1 ' + w + ' ' + (w / 2) + 'L' + w + ' ' + h + 'Z';
        else if (style === 'modern' || style === 'minimal') spec.radius = 0.6 * u;
        else { spec.mask = 'ellipse'; spec.border = { width: Math.max(2, 0.5 * u), color: o.namesFill ? C.mix(X.foilTone(P.foil) || P.accent, '#FFFFFF', 0.2) : C.mix(P.accent, '#FFFFFF', 0.3) }; }
        return { layers: [env.photo(spec)], h: h + (gap || 0) * u * s };
      };
    }
    function nameSpec(o) {
      var fo = o.fonts;
      return { font: fo.names, weight: fo.nw, italic: !!fo.ni, uppercase: !!fo.caps, tracking: fo.caps ? 0.08 : 0, lineHeight: 1.12, color: o.namesColor || o.ink, fill: o.namesFill || undefined, maxLines: 2 };
    }
    function namesBlock(k, gap) {
      /* Partner 1, their line, an ampersand, partner 2, their line. */
      return function (y, s, o) {
        var u = o.u, box = o.box, out = [], yy = y, fo = o.fonts;
        var sz = k * u * s * fo.nameK;
        function put(l, g) { out.push(l); yy = l.y + l.h + g * u * s; }
        function nm(id, text) { return env.text(Object.assign({ id: id, name: id === 'p1' ? 'Partner 1' : 'Partner 2', text: text, x: box.x, y: yy, w: box.w, size: sz, min: Math.min(sz, 3 * u), align: o.align, balance: o.align === 'center' }, nameSpec(o))); }
        function fam(id, text) { return env.text({ id: id, name: 'Family line', text: text, x: box.x, y: yy, w: box.w, size: 2.9 * u * s, min: Math.min(2.9 * u * s, 1.5 * u), font: fo.body, weight: fo.bw, italic: /Garamond|Lora|Playfair|Prata/.test(fo.body), align: o.align, maxLines: 2, color: o.muted, balance: o.align === 'center' }); }
        put(nm('p1', v.p1 || 'Partner 1'), v.p1line ? 0.6 : 1);
        if (v.p1line) put(fam('p1line', v.p1line), 1.4);
        put(env.text(Object.assign(nameSpec(o), { id: 'amp', name: 'And', text: fo.caps ? '&' : '&', x: box.x, y: yy, w: box.w, size: sz * 0.5, min: Math.min(sz * 0.5, 2 * u), align: o.align, maxLines: 1, font: /Bodoni|Italiana|Fraunces|Yeseva|Playfair/.test(fo.names) ? fo.names : fo.head, uppercase: false, color: o.acc, fill: o.namesFill || undefined })), 1);
        put(nm('p2', v.p2 || 'Partner 2'), v.p2line ? 0.6 : 0);
        if (v.p2line) put(fam('p2line', v.p2line), 0);
        return { layers: out, h: yy - y + (gap || 0) * u * s };
      };
    }
    function bigNames(k, gap) {
      return T('names', 'Names', names, k, function (o) { return Object.assign(nameSpec(o), { size: k * o.u * o.fonts.nameK, maxLines: 3 }); }, gap);
    }
    function dateText(e) {
      if (e.dateText) return e.dateText;
      return e.date ? M.date.format(e.date, 'dddd, D MMMM YYYY') : '';
    }
    function whereItems(e) {
      var hd = trId === 'jewish' && v.hebrewDate !== 'off' && e.date ? hebrewDate(e.date, v.hebrewDate === 'evening') : null;
      return [
        T('date', 'Date', [dateText(e), hd ? '' : e.time].filter(Boolean).join(' · '), 4.2, function (o) { return { font: o.fonts.head, weight: o.fonts.hw, maxLines: 2 }; }, hd ? 0.6 : 1.6),
        hd ? script('hebrew-date', 'Hebrew date', hd.he, 'Frank Ruhl Libre', 3.4, 0.2, 1.3) : null,
        hd ? T('hebrew-date-en', 'Hebrew date in English', hd.en, 2.8, function (o) { return { color: o.muted, italic: /Garamond|Lora/.test(o.fonts.body) }; }, 1) : null,
        T('time', 'Time', hd ? e.time : '', 3.6, function (o) { return { font: o.fonts.body, weight: o.fonts.bw, maxLines: 2 }; }, 2),
        T('venue', 'Venue', e.venue, 4, function (o) { return { font: o.fonts.head, weight: o.fonts.hw, maxLines: 2 }; }, 0.6),
        T('address', 'Address', v.address, 3, function (o) { return { color: o.muted, maxLines: 2 }; }, 2.4)
      ];
    }
    function notes(e, isMain) {
      var dress = (e.flags && e.flags.d) || (isMain ? v.dress : '');
      return [
        dress ? T('dress', 'Dress', dress, 2.8, function (o) { return { font: o.fonts.label, weight: o.fonts.lw, uppercase: true, tracking: 0.12, color: o.acc, maxLines: 2 }; }, 1.6) : null,
        isMain && v.sponsors ? T('sponsors', 'Sponsors', v.sponsors, 3, function (o) { return { color: o.muted, maxLines: 2 }; }, 1.6) : null,
        isMain && v.note ? T('note', 'Note', v.note, 3.2, function (o) { return { italic: /Garamond|Lora|Playfair/.test(o.fonts.body), maxLines: 3 }; }, 1.6) : null,
        isMain && v.rsvpBy ? label('rsvp-line', 'Reply by', 'Kindly reply by ' + M.date.format(v.rsvpBy, 'D MMMM YYYY'), 2.5, 0) : null
      ];
    }
    function head(o, isMain) {
      return [
        inv ? (inv.font ? script('invocation', 'Invocation', inv.text, inv.font, 3.2, 1.6, 1.5) : T('invocation', 'Invocation', inv.text, 2.8, function (oo) { return { italic: /Garamond|Lora|Playfair/.test(oo.fonts.body), color: oo.acc, maxLines: 2 }; }, 1.6)) : null,
        emblem(style === 'minimal' || style === 'modern' ? 9 : 14, 2.6)
      ];
    }
    var pages = [];
    function size(kind) {
      /* Pages with a size of their own: the RSVP card, menu and welcome sign. */
      if (kind === 'rsvp') return printSize ? { w: 1050, h: 1500, print: { paper: 'custom', w: 88.9, h: 127, dpi: 300 } } : { w: env.W, h: env.H };
      if (kind === 'menu') return printSize ? { w: 1200, h: 2700, print: { paper: 'custom', w: 101.6, h: 228.6, dpi: 300 } } : { w: 1080, h: 1920 };
      if (kind === 'welcome') return printSize ? { w: 2480, h: 3508, print: { paper: 'a4', w: 210, h: 297, dpi: 300 } } : { w: 1080, h: 1620 };
      return { w: env.W, h: env.H, print: env.size.print };
    }
    function lookFor(kind) { var s = size(kind), o = look(s.w, s.h, kind); o.print = s.print; return o; }

    /* 1. The main ceremony: the hero page. */
    var main = evs.filter(function (e) { return e.main; })[0];
    var o = lookFor('main');
    pages.push(compose(o, head(o, true).concat([
      env.tall ? photoItem(22, 3) : null,
      label('hosts', 'Line above', hostsLine, 2.7, 2),
      lang ? script('lang', 'Second language', lang.text, lang.font, 4.2, 1.4, lang.lh) : null,
      namesBlock(12, 2),
      v.localNames ? T('local-names', 'Names in another script', bidi(v.localNames), 4.2, function (oo) { return { font: scriptFont(v.localNames, oo.fonts.head), weight: 400, lineHeight: 1.45, color: oo.acc, maxLines: 2 }; }, 1.6) : null,
      T('line', 'Invitation line', inviteLine, 3.5, function (oo) { return { italic: /Garamond|Lora|Playfair/.test(oo.fonts.body) }; }, 2.4),
      divider(2.4),
      label('event', 'Event', main.name, 2.9, 1.4),
    ]).concat(whereItems(main)).concat(notes(main, true))));

    /* 2. Every other event, in date order. */
    evs.filter(function (e) { return !e.main; }).sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : 0; }).forEach(function (e) {
      var oe = lookFor('event');
      pages.push(compose(oe, head(oe, false).concat([
        label('names', 'Names', names, 2.7, 2.4),
        T('event', 'Event', e.name, 11, function (oo) { return Object.assign(nameSpec(oo), { size: 11 * oo.u * oo.fonts.nameK, maxLines: 2 }); }, 1.6),
        T('event-line', 'About the event', e.line, 3.3, function (oo) { return { italic: /Garamond|Lora|Playfair/.test(oo.fonts.body), color: oo.muted }; }, 2.4),
        divider(2.4)
      ]).concat(whereItems(e)).concat(notes(e, false))));
    });

    /* 3. The extras. */
    if (v.savedate) {
      var os = lookFor('savedate');
      pages.push(compose(os, [emblem(12, 2.6), photoItem(26, 3), label('kicker', 'Kicker', 'Save the date', 3.4, 2), bigNames(11, 2.4), divider(2.4),
        T('date', 'Date', v.date ? M.date.format(v.date, 'D MMMM YYYY') : 'Date to follow', 5.4, function (oo) { return { font: oo.fonts.head, weight: oo.fonts.hw, maxLines: 2 }; }, 1.4),
        T('place', 'Place', v.address || v.venue, 3.4, function (oo) { return { color: oo.muted, maxLines: 2 }; }, 2.6),
        label('follow', 'Note', 'Formal invitation to follow', 2.4, 0, function (oo) { return oo.muted; })]));
    }
    if (v.rsvpcard) {
      var sr = size('rsvp'), orv = look(sr.w, sr.h, 'rsvp');
      var bgLayers = [];
      var tmp = compose(orv, []);
      bgLayers = tmp.layers;
      var mainPlace = [main.venue, v.address].filter(Boolean).join(', ');
      pages.push(R.card(env, {
        W: sr.w, H: sr.h, print: sr.print, bg: orv.bg, under: orv.under, ink: orv.ink, muted: orv.muted, accent: orv.acc,
        head: orv.fonts.names, headW: orv.fonts.nw, titleFill: orv.namesFill, body: orv.fonts.body, bodyItalic: /Garamond|Lora/.test(orv.fonts.body),
        kicker: names, title: 'Kindly reply', by: v.rsvpBy ? 'by ' + M.date.format(v.rsvpBy, 'D MMMM YYYY') : '',
        via: v.rsvpVia || 'whatsapp', phone: v.phone, link: v.link, text: replyFor(v),
        event: v.date ? { title: main.name + ' · ' + names, date: main.date || v.date, time: main.time, place: mainPlace } : null,
        calendar: v.calendar !== false, map: v.mapKind && v.mapKind !== 'none' && !!mainPlace, mapKind: v.mapKind, place: mainPlace,
        margin: orv.box.x / orv.u, top: orv.box.y / orv.u, bottom: (sr.h - orv.box.y - orv.box.h) / orv.u, decor: bgLayers,
        foot: (v.rsvpVia === 'link' && !v.link) || ((v.rsvpVia || 'whatsapp') !== 'none' && (v.rsvpVia || 'whatsapp') !== 'link' && (v.rsvpVia || 'whatsapp') !== 'calendar' && !R.digits(v.phone)) ? 'Add your number in the form so replies reach you.' : ''
      }));
      if ((v.rsvpVia === 'whatsapp' || v.rsvpVia === 'sms' || !v.rsvpVia) && !R.digits(v.phone)) env.warn('input', 'Add the number replies should go to.', 'phone');
    }
    if (v.menu) {
      var om = lookFor('menu');
      var items = (v.menuItems && v.menuItems.length ? v.menuItems : MENUS[tr.menu] || MENUS.western).slice(0, 10);
      var list = [];
      items.forEach(function (it, i) {
        var parts = String(it).split(/\s+[—–-]\s+/);
        list.push(T('dish-' + (i + 1), 'Dish', parts[0], 4, function (oo) { return { font: oo.fonts.head, weight: oo.fonts.hw, maxLines: 2 }; }, parts[1] ? 0.4 : 2.6));
        if (parts[1]) list.push(T('dish-note-' + (i + 1), 'Dish note', parts.slice(1).join(' — '), 2.8, function (oo) { return { color: oo.muted, italic: /Garamond|Lora|Playfair/.test(oo.fonts.body), maxLines: 2 }; }, 2.6));
      });
      pages.push(compose(om, [emblem(11, 2.4), label('names', 'Names', names, 2.6, 1.6), T('menu-title', 'Menu', 'Menu', 10, function (oo) { return nameSpec(oo); }, 1.4), divider(3.6)].concat(list)));
    }
    if (v.welcome) {
      var ow = lookFor('welcome');
      pages.push(compose(ow, [emblem(16, 3), label('kicker', 'Welcome', 'Welcome to the wedding of', 3.2, 2.4), lang ? script('lang', 'Second language', lang.text, lang.font, 4.4, 1.6, lang.lh) : null,
        bigNames(13, 2.6), divider(2.6), T('date', 'Date', v.date ? M.date.format(v.date, 'D MMMM YYYY') : '', 4.6, function (oo) { return { font: oo.fonts.head, weight: oo.fonts.hw }; }, 1)]));
    }
    if (v.thanks) {
      var ot = lookFor('thanks');
      pages.push(compose(ot, [emblem(12, 2.6), photoItem(26, 3), T('thanks', 'Thank you', 'Thank you', 13, function (oo) { return Object.assign(nameSpec(oo), { size: 13 * oo.u * oo.fonts.nameK }); }, 2),
        T('thanks-line', 'Thanks line', 'for celebrating with us, and for your love and blessings', 3.6, function (oo) { return { italic: /Garamond|Lora|Playfair/.test(oo.fonts.body) }; }, 2.6),
        divider(2.4), label('names', 'Names', names, 2.8, 1), T('date', 'Date', v.date ? M.date.format(v.date, 'D MMMM YYYY') : '', 3, function (oo) { return { color: oo.muted }; }, 0)]));
    }
    return { name: 'Wedding suite — ' + names, pages: pages.slice(0, 16) };
  }

  /* Pure helpers for tests and agents. */
  M.weddings = { TRADITIONS: TRAD, LANGS: LANGS, STYLES: STYLES, hebrewDate: hebrewDate, gematria: gematria, events: function (v) { return eventsOf(v || {}, TRAD[(v || {}).tradition] || TRAD.christian); }, defaultRows: defaultRows, bidi: bidi, scriptFont: scriptFont, motif: motif, band: band };

  /* The phone pattern and map list come from the RSVP kit; maker files load in any order. */
  if (M.rsvp) register(); else (M.rsvpWait = M.rsvpWait || []).push(register);
})();
