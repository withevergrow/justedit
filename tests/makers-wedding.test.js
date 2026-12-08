'use strict';
/* Wedding suite (docs/MAKERS.md, "Wedding suite") and RSVP without a server ("RSVP without a server"): every tradition ×
   look × size × {sample with every page, minimal, worst} builds clean, the events and wording are each tradition's,
   nothing assumes a bride and groom, religious lines are opt-in, Hebrew and Arabic lines are wrapped right to left, and
   the RSVP payloads (wa.me, sms:, VEVENT, .ics, map links) are exact and read back from the rendered cards. */
const path = require('path');

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers);
  await page.evaluate(() => LE.makers.ready());
  return page;
}
async function withDecoder(page) {
  await page.addScriptTag({ path: path.join(__dirname, 'lib', 'jsqr.js') });
  await page.evaluate(() => {
    /* Reads the code drawn by the layer with this id (a page may hold several codes). */
    window.__readQR = async (doc, id) => {
      const scale = 2400 / Math.max(doc.width, doc.height);
      const c = await LE.makers.renderPage(doc, { scale: scale });
      const re = new RegExp('^' + (id || 'qr') + '(-\\d+)?$'); const l = doc.layers.filter((x) => re.test(x.id))[0];
      if (!l) return null;
      const pad = l.w * 0.08, x = Math.max(0, (l.x - pad) * scale), y = Math.max(0, (l.y - pad) * scale), w = (l.w + 2 * pad) * scale, hh = (l.h + 2 * pad) * scale;
      const d = c.getContext('2d').getImageData(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(hh));
      const r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
      return r ? r.data : null;
    };
  });
}

const cases = {};
const GROUPS = ['christian', 'catholic', 'civil', 'hindu-north', 'hindu-south', 'jain', 'sikh', 'muslim', 'parsi', 'jewish', 'chinese', 'buddhist', 'nigerian', 'greek', 'interfaith'].map((t) => [t]);
GROUPS.forEach((trs) => {
  cases['every tradition × look × size builds clean with sample, minimal and worst values (' + trs.join(', ') + ')'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const res = await page.evaluate(async (trs) => {
      const m = LE.makers.get('weddingsuite');
      const out = { builds: 0, pages: 0, problems: [] };
      const fonts = LE.fonts.list().map((f) => f.family);
      const cs = LE.makers.cases('weddingsuite', ['sample:people-07']);
      for (const t of trs) {
        const sets = {
          sample: Object.assign({}, cs.sample, { tradition: t, menu: true, welcome: true, thanks: true, invocation: true }),
          minimal: Object.assign({}, cs.minimal, { tradition: t }),
          worst: Object.assign({}, cs.worst, { tradition: t })
        };
        for (const st of m.styles) for (const sz of m.sizes) for (const cn of Object.keys(sets)) {
          let r;
          try { r = await LE.makers.build('weddingsuite', sets[cn], { style: st.id, size: sz.id, today: '2026-11-18' }); }
          catch (e) { out.problems.push(t + '/' + st.id + '/' + sz.id + '/' + cn + ' threw ' + e.message); continue; }
          out.builds++;
          if (r.pages[0].width !== sz.w || r.pages[0].height !== sz.h) out.problems.push(t + '/' + st.id + '/' + sz.id + ' first page size');
          if (cn === 'sample' && r.pages.length !== LE.makers.weddings.TRADITIONS[t].ev.length + 5) out.problems.push(t + ' sample pages ' + r.pages.length);
          r.pages.forEach((pg, pi) => {
            out.pages++;
            if (!pg.maker || pg.maker.id !== 'weddingsuite' || pg.maker.style !== st.id) out.problems.push(t + ' maker meta');
            if (pg.print && Math.abs(pg.width / pg.height - pg.print.w / pg.print.h) > 0.01) out.problems.push(t + ' print shape');
            LE.makers.check(pg).forEach((p) => out.problems.push(t + '/' + st.id + '/' + sz.id + '/' + cn + '/p' + (pi + 1) + ' ' + p.kind + ': ' + p.message));
            pg.layers.forEach((l) => {
              if (l.type === 'text' && fonts.indexOf(l.font) < 0) out.problems.push('font ' + l.font);
              if (l.type === 'image' && !l.slot) out.problems.push('photo without slot');
              if (l.type === 'text' && /[֐-ࣿ]/.test(l.text) && !(l.text.charAt(0) === '‏' && l.text.charAt(l.text.length - 1) === '‏')) out.problems.push(t + ' RTL text not wrapped: ' + l.id);
              if (l.type === 'text' && /\b(bride|groom)s?\b/i.test(l.text)) out.problems.push(t + ' assumes bride/groom: ' + l.text);
            });
          });
        }
      }
      return out;
    }, trs);
    h.assert(res.builds === trs.length * 10 * 3 * 3, 'builds ' + res.builds);
    h.assert(!res.problems.length, res.problems.slice(0, 6).join(' | '));
    h.assert.noErrors(page, [/404/]);  /* the Chinese font is fetched at deploy time; without it the device font draws */
  };
});

cases['each tradition carries its own events, wording and motifs; religious lines are opt-in; Hebrew and Arabic read right to left'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const W = LE.makers.weddings, T = W.TRADITIONS;
    const names = (t) => T[t].ev.map((e) => e[0]);
    const main = (t) => T[t].ev.filter((e) => e[4] && e[4].m).map((e) => e[0]);
    const texts = async (vals, style) => {
      const b = await LE.makers.build('weddingsuite', vals, { style: style || 'gilded', size: 'portrait', today: '2026-11-18' });
      return b.pages.map((p) => p.layers.filter((l) => l.type === 'text').map((l) => l.text).join(' | '));
    };
    const base = { p1: 'Sam', p2: 'Alex', date: '2027-06-12', time: '4 pm', venue: 'Hall', phone: '+44 7700 900123' };
    const muslim = await texts(Object.assign({ tradition: 'muslim' }, base));
    const muslimInv = await texts(Object.assign({ tradition: 'muslim', invocation: true }, base));
    const jewish = await texts(Object.assign({ tradition: 'jewish', hebrewDate: 'day' }, base));
    const jewishEve = W.hebrewDate('2027-06-12', true), jewishDay = W.hebrewDate('2027-06-12', false);
    const sikh = await texts(Object.assign({ tradition: 'sikh' }, base));
    const chinese = await LE.makers.build('weddingsuite', Object.assign({ tradition: 'chinese' }, base), { style: 'jewel', size: 'portrait' });
    const custom = W.events({ tradition: 'hindu-north', date: '2027-02-14', events: [['Haldi', '', '', ''], ['Sangeet', '2027-02-12', '8 pm', 'Lawn'], ['Pheras', 'Sunday morning', '', '']] });
    return {
      hinduN: names('hindu-north'), hinduS: names('hindu-south'), sikhEv: names('sikh'), jewEv: names('jewish'), musEv: names('muslim'), chEv: names('chinese'), parsiEv: names('parsi'), nigEv: names('nigerian'), cathMain: main('catholic'),
      mains: Object.keys(T).map((t) => main(t).length),
      count: Object.keys(T).length, motifs: new Set(Object.keys(T).map((t) => T[t].motif)).size,
      bismillahOff: muslim.join(' ').indexOf('بِسْمِ') < 0, bismillahOn: muslimInv[0].indexOf('بِسْمِ') >= 0,
      hebrewTitle: jewish[0].indexOf('קול ששון') >= 0, hebrewDate: jewish[0].indexOf(jewishDay.he) >= 0, eveDiffers: jewishEve.en !== jewishDay.en,
      gem: [W.gematria(15), W.gematria(16), W.gematria(5787), W.gematria(1), W.gematria(30)],
      hd: W.hebrewDate('2027-02-14').en,
      sikhModest: sikh[0].indexOf('cover your head') >= 0 && !/alcohol|cocktail|bar\b/i.test(sikh.join(' ')),
      xi: chinese.pages[0].layers.some((l) => l.type === 'text' && l.text === '囍'),
      custom: custom.map((e) => [e.name, e.date || e.dateText, e.time, e.venue, e.main]),
      bidi: W.bidi('שלום.'), latin: W.bidi('Hello'),
      fonts: [W.scriptFont('आशा', 'x'), W.scriptFont('ਆਸ਼ਾ', 'x'), W.scriptFont('אסתר', 'x'), W.scriptFont('عائشہ', 'x'), W.scriptFont('عائشة', 'x'), W.scriptFont('美玲', 'x'), W.scriptFont('Ana', 'x')]
    };
  });
  h.assert.equal(r.count, 15);
  h.assert(r.motifs >= 13, 'motifs ' + r.motifs);
  h.assert(r.mains.every((n) => n === 1), 'one main ceremony each');
  ['Roka', 'Haldi', 'Mehndi', 'Sangeet', 'Baraat', 'Reception'].forEach((e) => h.assert(r.hinduN.indexOf(e) >= 0, 'north ' + e));
  ['Nichayathartham', 'Nalangu', 'Muhurtham', 'Reception'].forEach((e) => h.assert(r.hinduS.indexOf(e) >= 0, 'south ' + e));
  ['Kurmai', 'Mehndi', 'Jaggo', 'Anand Karaj', 'Reception'].forEach((e) => h.assert(r.sikhEv.indexOf(e) >= 0, 'sikh ' + e));
  ['Aufruf', 'Kabbalat panim and tisch', 'Ketubah signing', 'Chuppah', 'Reception', 'Sheva brachot'].forEach((e) => h.assert(r.jewEv.indexOf(e) >= 0, 'jewish ' + e));
  ['Mangni', 'Mehndi', 'Nikah', 'Walima'].forEach((e) => h.assert(r.musEv.indexOf(e) >= 0, 'muslim ' + e));
  ['Guo da li', 'Tea ceremony', 'Wedding banquet'].forEach((e) => h.assert(r.chEv.indexOf(e) >= 0, 'chinese ' + e));
  ['Madhavsaro', 'Adarni', 'Lagan'].forEach((e) => h.assert(r.parsiEv.indexOf(e) >= 0, 'parsi ' + e));
  ['Traditional engagement', 'White wedding'].forEach((e) => h.assert(r.nigEv.indexOf(e) >= 0, 'nigerian ' + e));
  h.assert.equal(r.cathMain[0], 'Nuptial Mass');
  h.assert(r.bismillahOff && r.bismillahOn, 'the bismillah appears only when chosen');
  h.assert(r.hebrewTitle && r.hebrewDate && r.eveDiffers, 'Hebrew title and date ' + JSON.stringify(r));
  h.assert.equal(r.gem.join(','), 'ט״ו,ט״ז,תשפ״ז,א׳,ל׳');
  h.assert.equal(r.hd, '7 Adar I 5787');
  h.assert(r.sikhModest, 'Anand Karaj wording is gurdwara-appropriate');
  h.assert(r.xi, 'double happiness');
  h.assert.equal(JSON.stringify(r.custom), JSON.stringify([['Haldi', '2027-02-13', '10 am', '', false], ['Sangeet', '2027-02-12', '8 pm', 'Lawn', false], ['Pheras', 'Sunday morning', '8 pm', '', true]]));
  h.assert.equal(r.bidi, '‏שלום.‏');
  h.assert.equal(r.latin, 'Hello');
  h.assert.equal(r.fonts.join(','), 'Tiro Devanagari Hindi,Noto Serif Gurmukhi,Frank Ruhl Libre,Noto Nastaliq Urdu,Amiri,Noto Sans SC,x');
  h.assert.noErrors(page, [/404/]);  /* the Chinese font is fetched at deploy time; without it the device font draws */
};

cases['RSVP payloads are exact: wa.me and sms text encoding, VEVENT and .ics, map links'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const R = LE.makers.rsvp;
    const text = R.replyText({ title: 'Asha & Rohan · Nikah', when: '14 February 2027' });
    const ev = { title: 'Nikah · Asha & Rohan', date: '2027-02-14', time: '9.00 to 10.30 am', place: 'The Banyan Courtyard, 12 Lake Road; Udaipur', note: 'Dinner, then dancing\nAll welcome' };
    const ics = R.ics([ev, { title: 'Walima', date: '2027-02-15', time: '11 pm' }, { title: 'All day', date: '2027-02-16' }, { title: 'Ünïcødé ' + 'é'.repeat(80), date: '2027-02-17', time: 'noon' }], { name: 'Asha & Rohan' });
    const lines = ics.split('\r\n');
    return {
      text, wa: R.wa('+91 98765-43210', 'Yes & 2 guests?\nThanks!'), waNo: R.wa('', 'Hi'), waIntl: R.wa('0044 7700 900123', 'x'), sms: R.sms('+1 (415) 555-0100', 'Yes, 2'),
      times: ['5 pm', '17:30', '9.00 to 10.30 am', 'noon', '7 pm till late', '12 am', 'Sunday'].map((t) => JSON.stringify(R.parseTime(t))),
      vevent: R.vevent(ev), noDate: R.vevent({ title: 'x' }),
      crlf: ics.indexOf('\n') === ics.indexOf('\r\n') + 1 && !/[^\r]\n/.test(ics), endsCrlf: /\r\n$/.test(ics),
      maxOctets: Math.max(...lines.map((l) => new TextEncoder().encode(l).length)),
      begins: (ics.match(/BEGIN:VEVENT/g) || []).length, ends: (ics.match(/END:VEVENT/g) || []).length,
      head: lines.slice(0, 2).join('|'), uid: lines.filter((l) => /^UID:/.test(l)).length,
      allday: ics.indexOf('DTSTART;VALUE=DATE:20270216') >= 0 && ics.indexOf('DTEND;VALUE=DATE:20270217') >= 0,
      overnight: ics.indexOf('DTSTART:20270215T230000') >= 0 && ics.indexOf('DTEND:20270216T020000') >= 0,
      unfolded: ics.replace(/\r\n /g, '').indexOf('SUMMARY:Ünïcødé ' + 'é'.repeat(80)) >= 0,
      escaped: ics.indexOf('LOCATION:The Banyan Courtyard\\, 12 Lake Road\\; Udaipur') >= 0 && ics.indexOf('DESCRIPTION:Dinner\\, then dancing\\nAll welcome') >= 0,
      maps: [R.map('12 Lake Road, Udaipur', 'web'), R.map('12 Lake Road, Udaipur', 'osm'), R.map('12 Lake Road, Udaipur', 'geo'), R.map('', 'web')]
    };
  });
  h.assert.equal(r.text, 'RSVP: Asha & Rohan · Nikah\n14 February 2027\nName: \nAttending: Yes / No\nNumber of guests: \nDietary needs: ');
  h.assert.equal(r.wa, 'https://wa.me/919876543210?text=Yes%20%26%202%20guests%3F%0AThanks%21');
  h.assert.equal(r.waNo, 'https://wa.me/?text=Hi');
  h.assert.equal(r.waIntl, 'https://wa.me/447700900123?text=x');
  h.assert.equal(r.sms, 'sms:+14155550100?&body=Yes%2C%202');
  h.assert.equal(r.times.join(' '), '{"h":17,"m":0} {"h":17,"m":30} {"h":9,"m":0,"eh":10,"em":30} {"h":12,"m":0} {"h":19,"m":0} {"h":0,"m":0} null');
  h.assert.equal(r.vevent, 'BEGIN:VEVENT\nSUMMARY:Nikah · Asha & Rohan\nDTSTART:20270214T090000\nDTEND:20270214T103000\nLOCATION:The Banyan Courtyard\\, 12 Lake Road\\; Udaipur\nDESCRIPTION:Dinner\\, then dancing\\nAll welcome\nEND:VEVENT');
  h.assert.equal(r.noDate, '');
  h.assert(r.crlf && r.endsCrlf, 'CRLF line ends');
  h.assert(r.maxOctets <= 75, 'folded at 75 octets: ' + r.maxOctets);
  h.assert(r.begins === 4 && r.ends === 4 && r.uid === 4, 'four events');
  h.assert.equal(r.head, 'BEGIN:VCALENDAR|VERSION:2.0');
  h.assert(r.allday && r.overnight && r.unfolded && r.escaped, JSON.stringify(r).slice(0, 300));
  h.assert.equal(r.maps.join(' '), 'https://www.google.com/maps/search/?api=1&query=12%20Lake%20Road%2C%20Udaipur https://www.openstreetmap.org/search?query=12%20Lake%20Road%2C%20Udaipur geo:0,0?q=12%20Lake%20Road%2C%20Udaipur ');
};

cases['RSVP codes read back from the rendered cards: wedding suite, invitation with QR, event kit'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await withDecoder(page);
  const r = await page.evaluate(async () => {
    const R = LE.makers.rsvp;
    const vals = { tradition: 'sikh', p1: 'Simran', p2: 'Arjun', date: '2027-03-06', time: '10 am', venue: 'Gurdwara Sahib', address: 'Southall', phone: '+44 7700 900123', rsvpBy: '2027-02-01' };
    const ws = await LE.makers.build('weddingsuite', vals, { style: 'heritage', size: 'portrait' });
    const card = ws.pages.filter((p) => p.layers.some((l) => /^rsvp-title/.test(l.id)))[0];
    const ws2 = await LE.makers.build('weddingsuite', Object.assign({}, vals, { rsvpVia: 'sms' }), { style: 'noir', size: 'card5x7' });
    const card2 = ws2.pages.filter((p) => p.layers.some((l) => /^rsvp-title/.test(l.id)))[0];
    const qi = await LE.makers.build('qrinvite', { names: 'Mia & Noah', date: '2027-05-01', time: '3 pm', venue: 'The Barn', linkKind: 'whatsapp', phone: '+1 415 555 0100', rsvpCard: true }, { style: 'wedding', size: 'portrait' });
    const qc = await LE.makers.build('qrinvite', { names: 'Mia & Noah', date: '2027-05-01', time: '3 pm', venue: 'The Barn', linkKind: 'calendar' }, { style: 'maison', size: 'portrait' });
    const ek = await LE.makers.build('eventkit', { event: 'Rooftop Supper', date: '2026-12-12', time: '7 pm', place: 'The Terrace', rsvpVia: 'whatsapp', phone: '+91 98765 43210' }, { style: 'party', size: 'a4' });
    const ekCard = ek.pages.filter((p) => p.layers.some((l) => /^rsvp-title/.test(l.id)))[0];
    const want = R.wa(vals.phone, R.replyText({ title: 'Simran & Arjun · Anand Karaj', when: '6 March 2027' }));
    return {
      want, got: await window.__readQR(card, 'qr'), cal: await window.__readQR(card, 'qr-calendar'), map: await window.__readQR(card, 'qr-map'),
      sms: await window.__readQR(card2, 'qr'), card2Print: card2.print && card2.print.w,
      qi: await window.__readQR(qi.pages[0], 'qr'), qiPages: qi.pages.length, qc: await window.__readQR(qc.pages[0], 'qr'),
      ek: ekCard ? await window.__readQR(ekCard, 'qr') : null, ekPages: ek.pages.length,
      checks: [card, card2, qi.pages[1], ekCard].map((p) => p ? LE.makers.check(p).length : -1)
    };
  });
  h.assert.equal(r.got, r.want);
  h.assert(/^BEGIN:VEVENT\nSUMMARY:Anand Karaj · Simran & Arjun\nDTSTART:20270306T100000\nDTEND:20270306T130000\nLOCATION:Gurdwara Sahib\\, Southall\nEND:VEVENT$/.test(r.cal || ''), 'calendar code: ' + r.cal);
  h.assert.equal(r.map, 'https://www.google.com/maps/search/?api=1&query=Gurdwara%20Sahib%2C%20Southall');
  h.assert(/^sms:\+447700900123\?&body=RSVP%3A%20Simran/.test(r.sms || ''), 'sms ' + r.sms);
  h.assert.equal(r.card2Print, 88.9);
  h.assert(/^https:\/\/wa\.me\/14155550100\?text=RSVP%3A%20Mia%20%26%20Noah%0A1%20May%202027/.test(r.qi || ''), 'invitation code ' + r.qi);
  h.assert.equal(r.qiPages, 2);
  h.assert(/^BEGIN:VEVENT\nSUMMARY:Mia & Noah\nDTSTART:20270501T150000/.test(r.qc || ''), 'calendar invitation ' + r.qc);
  h.assert(/^https:\/\/wa\.me\/919876543210\?text=RSVP%3A%20Rooftop%20Supper/.test(r.ek || ''), 'event kit ' + r.ek);
  h.assert.equal(r.checks.join(','), '0,0,0,0');
};

cases['the wedding suite form: folds, explainers, "Edit this tradition’s events" and the calendar download'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => LEStudioMakers.open('weddingsuite'));
  await page.waitForFunction(() => document.querySelector('.mk-render') && document.querySelector('.mk-ws-events'), null, { timeout: 60000 });
  const info = await page.evaluate(() => ({
    folds: [...document.querySelectorAll('.mk-sheet details.mk-fold')].map((d) => d.getAttribute('data-name')),
    helps: [...document.querySelectorAll('.mk-sheet .mk-field[data-key]')].filter((n) => !n.getAttribute('data-le-help')).map((n) => n.getAttribute('data-key')),
    tools: !!document.querySelector('.mk-sheet [data-le-help="rsvp-ics"]'), edit: !!document.querySelector('.mk-ws-events button')
  }));
  h.assert.equal(info.folds.join('|'), 'Events|Pages in the set|RSVP|Wording and language|Photo and colour');
  h.assert.equal(info.helps.length, 0, 'fields without help: ' + info.helps.join());
  h.assert(info.tools && info.edit, 'tools');
  await page.click('.mk-ws-events button');
  const rows = await page.evaluate(() => LEStudioMakers && document.querySelectorAll('.mk-sheet .mk-list .mk-row').length);
  h.assert.equal(rows, 7);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.mk-sheet [data-le-help="rsvp-ics"]')]);
  const fs = require('fs');
  const txt = fs.readFileSync(await dl.path(), 'utf8');
  h.assert(/^BEGIN:VCALENDAR\r\n/.test(txt) && (txt.match(/BEGIN:VEVENT/g) || []).length === 7, 'ics with the seven events');
  h.assert(/\.ics$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  h.assert(await h.noOverflow(page), 'no horizontal overflow at 390 px');
  h.assert.noErrors(page, [/404/]);  /* the Chinese font is fetched at deploy time; without it the device font draws */
};

module.exports = cases;
