/* RSVP without a server, for every invitation maker (wedding suite, invitation with QR, event kit). Not a maker: it
   registers nothing and publishes LE.makers.rsvp. Everything here is pure and deterministic, so tests can assert the
   payloads exactly (docs/MAKERS.md, "RSVP without a server"):

   - wa(phone, text)     https://wa.me/<digits>?text=<prefilled reply>   (opens a chat with the host, reply typed in)
   - sms(phone, text)    sms:+<digits>?&body=<reply>                     (works on Android and iOS)
   - vevent(ev)          BEGIN:VEVENT … END:VEVENT                         (a QR phone cameras offer to add to the calendar)
   - ics(events, o)      a whole .ics file (CRLF, folded at 75 octets)     (downloaded from the form, never uploaded)
   - map(place, kind)    a web map search, OpenStreetMap search or a geo: link built from the venue and address
   - card(env, o)        an RSVP card page drawn in the maker's own colours and type

   Nothing is fetched and nothing is invented: without a phone number the WhatsApp link opens the share sheet with the
   reply filled in, and without a date there is no calendar code. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var PHONE_RE = '^\\+?[0-9 ().-]{6,22}$';
  function digits(phone) {
    var s = String(phone || '').trim();
    var d = s.replace(/[^0-9]/g, '');
    if (!s || d.length < 6) return '';
    if (/^00/.test(d) && s.charAt(0) !== '+') d = d.slice(2);
    return d.slice(0, 15);
  }
  function enc(s) { return encodeURIComponent(String(s || '')).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }

  /* The reply a guest sends: the occasion, the date and blanks to fill. */
  function replyText(o) {
    o = o || {};
    var lines = [];
    lines.push('RSVP' + (o.title ? ': ' + o.title : ''));
    if (o.when) lines.push(o.when);
    lines.push('Name: ');
    lines.push('Attending: Yes / No');
    lines.push('Number of guests: ');
    if (o.ask !== false) lines.push(o.extra || 'Dietary needs: ');
    return lines.join('\n');
  }
  function wa(phone, text) {
    var d = digits(phone);
    return 'https://wa.me/' + d + '?text=' + enc(text);
  }
  function sms(phone, text) {
    var d = digits(phone);
    return 'sms:' + (d ? '+' + d : '') + '?&body=' + enc(text);
  }

  /* ---------- Times and calendar entries ---------- */
  /* The first clock time in free text ("5 pm", "17:30", "9.00 to 10.30 am", "noon", "7 pm till late"), and an end
     time when a range is written. Returns { h, m, eh, em } or null. */
  function parseTime(s) {
    s = String(s || '').toLowerCase().replace(/a\.m\./g, 'am').replace(/p\.m\./g, 'pm');
    if (/\bnoon\b/.test(s) && !/\d/.test(s)) return { h: 12, m: 0 };
    if (/\bmidnight\b/.test(s) && !/\d/.test(s)) return { h: 0, m: 0 };
    var re = /(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|noon)?/g, hits = [], mm;
    while ((mm = re.exec(s)) && hits.length < 2) {
      var h = +mm[1], mi = mm[2] ? +mm[2] : 0;
      if (h > 23 || mi > 59) continue;
      hits.push({ h: h, m: mi, ap: mm[3] || '' });
    }
    if (!hits.length) return null;
    /* "9.00 to 10.30 am": the meridiem written once applies to both. */
    var last = hits[hits.length - 1].ap;
    hits.forEach(function (t) {
      var ap = t.ap || last;
      if (ap === 'pm' && t.h < 12) t.h += 12;
      else if (ap === 'am' && t.h === 12) t.h = 0;
      else if (ap === 'noon') { t.h = 12; }
    });
    var out = { h: hits[0].h, m: hits[0].m };
    if (hits[1] && (hits[1].h * 60 + hits[1].m) > (out.h * 60 + out.m)) { out.eh = hits[1].h; out.em = hits[1].m; }
    return out;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(iso) { return String(iso || '').replace(/-/g, ''); }
  function addDaysIso(iso, n) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!p) return '';
    var d = new Date(Date.UTC(+p[1], +p[2] - 1, +p[3] + n));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* iCalendar text escaping (RFC 5545 3.3.11). */
  function esc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  /* Start and end lines for one event: floating local time (no zone, so it stays the time written on the card), or a
     whole day when no time can be read. Default length three hours. */
  function times(ev) {
    var t = parseTime(ev.time);
    if (!t) return ['DTSTART;VALUE=DATE:' + ymd(ev.date), 'DTEND;VALUE=DATE:' + ymd(addDaysIso(ev.date, 1))];
    var start = t.h * 60 + t.m, end = t.eh != null ? t.eh * 60 + t.em : start + (ev.hours || 3) * 60;
    var endDate = ev.date;
    if (end >= 24 * 60) { end -= 24 * 60; endDate = addDaysIso(ev.date, 1); }
    return ['DTSTART:' + ymd(ev.date) + 'T' + pad(t.h) + pad(t.m) + '00', 'DTEND:' + ymd(endDate) + 'T' + pad(Math.floor(end / 60)) + pad(end % 60) + '00'];
  }
  function hash(str) { var h = 0x811c9dc5; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  function veventLines(ev, full) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date || '')) return null;
    var L = ['BEGIN:VEVENT'];
    if (full) L.push('UID:' + hash([ev.title, ev.date, ev.time, ev.place].join('|')) + '-' + ymd(ev.date) + '@justedit.io', 'DTSTAMP:' + ymd(ev.date) + 'T000000Z');
    L.push('SUMMARY:' + esc(ev.title || 'Celebration'));
    L = L.concat(times(ev));
    if (ev.place) L.push('LOCATION:' + esc(ev.place));
    if (ev.note) L.push('DESCRIPTION:' + esc(ev.note));
    L.push('END:VEVENT');
    return L;
  }
  /* The QR form: a bare VEVENT, which phone cameras offer to add to the calendar. Newlines, not CRLF, keep it small. */
  function vevent(ev) { var L = veventLines(ev || {}, false); return L ? L.join('\n') : ''; }
  /* Folding at 75 octets (UTF-8), continuation lines start with a space. */
  function fold(line) {
    var out = [], cur = '', bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i), cp = line.charCodeAt(i);
      if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < line.length) { ch += line.charAt(++i); }
      var b = unescape(encodeURIComponent(ch)).length;
      if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  function ics(events, o) {
    o = o || {};
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JustEdit//Invitations//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    if (o.name) L.push('X-WR-CALNAME:' + esc(o.name));
    (events || []).forEach(function (ev) { var v = veventLines(ev, true); if (v) L = L.concat(v); });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  /* ---------- Maps ---------- */
  var MAPS = [{ id: 'web', name: 'Any phone (web map)' }, { id: 'osm', name: 'OpenStreetMap' }, { id: 'geo', name: 'Map app (geo:)' }];
  function map(place, kind) {
    var q = String(place || '').replace(/\s+/g, ' ').trim();
    if (!q) return '';
    if (kind === 'geo') return 'geo:0,0?q=' + enc(q);
    if (kind === 'osm') return 'https://www.openstreetmap.org/search?query=' + enc(q);
    return 'https://www.google.com/maps/search/?api=1&query=' + enc(q);
  }

  /* One payload by kind. o: { phone, text, link, event, place, mapKind } */
  function payload(kind, o) {
    o = o || {};
    if (kind === 'whatsapp') return wa(o.phone, o.text);
    if (kind === 'sms') return sms(o.phone, o.text);
    if (kind === 'calendar') return o.event ? vevent(o.event) : '';
    if (kind === 'map') return o.link || map(o.place, o.mapKind);
    if (kind === 'link') return o.link || '';
    return '';
  }
  var CAPTIONS = { whatsapp: 'Scan to reply on WhatsApp', sms: 'Scan to reply by text', link: 'Scan to reply online', calendar: 'Scan to add to your calendar', map: 'Scan for directions' };

  /* ---------- The RSVP card ----------
     o: { W, H, bg (colour or background), under (solid colour text sits on), ink, muted, accent, head, headW, headItalic,
          body, title, kicker, by, names, via, phone, link, text, event, place, mapKind, map (bool), align, frame,
          decor: [layers under the words], foot } → a page. */
  function card(env, o) {
    var C = env.color, W = o.W, H = o.H, u = Math.min(W, H) / 100;
    var page = env.page(o.bg, o.own === false ? undefined : { w: W, h: H, print: o.print });
    var under = o.under || (typeof o.bg === 'string' ? o.bg : '#FFFFFF');
    var ink = C.readable(under, [o.ink || '#1B1A20']), muted = C.readable(under, [o.muted || ink, ink]);
    var accText = C.ensure(o.accent || ink, under, 4.5);
    var L = (o.decor || []).filter(Boolean);
    var via = o.via || 'whatsapp';
    var main = via === 'none' ? '' : payload(via, o);
    var mapCode = o.map ? map(o.place, o.mapKind) : '';
    var cal = o.calendar && via !== 'calendar' && o.event ? vevent(o.event) : '';
    var mx = (o.margin || 12) * u, top = (o.top || 10) * u, bottom = (o.bottom || 9) * u;
    var x = mx, w = W - 2 * mx;
    function stack(s, q) {
      var out = [], y = 0;
      function push(l, gap) { l.y = y; out.push(l); y += l.h + (gap || 0); return l; }
      if (o.kicker) push(env.text({ id: 'rsvp-kicker', name: 'RSVP kicker', text: o.kicker, x: x, y: 0, w: w, font: o.body, weight: 700, size: 3.2 * u * s, min: 1.8 * u, maxLines: 2, uppercase: true, tracking: 0.16, align: 'center', color: accText }), 2.4 * u * s);
      push(env.text({ id: 'rsvp-title', name: 'RSVP title', text: o.title || 'Kindly reply', x: x, y: 0, w: w, font: o.head, weight: o.headW || 400, italic: !!o.headItalic, size: 11 * u * s, min: 4 * u, maxLines: 2, lineHeight: 1.08, align: 'center', color: o.titleFill ? ink : C.ensure(o.accent || ink, under, 4.5), fill: o.titleFill || undefined, balance: true }), 2 * u * s);
      if (o.by) push(env.text({ id: 'rsvp-by', name: 'Reply by', text: o.by, x: x, y: 0, w: w, font: o.body, weight: 400, italic: !!o.bodyItalic, size: 4 * u * s, min: 2 * u, maxLines: 2, align: 'center', color: ink, balance: true }), 3.2 * u * s);
      if (o.names) push(env.text({ id: 'rsvp-names', name: 'Names', text: o.names, x: x, y: 0, w: w, font: o.body, weight: 700, size: 3.2 * u * s, min: 1.8 * u, maxLines: 2, uppercase: true, tracking: 0.12, align: 'center', color: muted, balance: true }), 3.4 * u * s);
      if (main) {
        var tile = q + 3.2 * u, tx = (W - tile) / 2;
        out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: tx, y: y, w: tile, h: tile, fill: '#FFFFFF', radius: 1.4 * u, stroke: C.contrast('#FFFFFF', under) < 1.3 ? { width: Math.max(2, 0.2 * u), color: C.mix(under, ink, 0.3) } : null }));
        out.push(env.qr(main, { id: 'qr', name: 'RSVP code', x: tx + 1.6 * u, y: y + 1.6 * u, w: q, h: q, color: '#111111', background: '#FFFFFF', quiet: 4, level: 'M' }));
        y += tile + 2 * u * s;
        push(env.text({ id: 'rsvp-caption', name: 'Code caption', text: CAPTIONS[via] || 'Scan to reply', x: x, y: 0, w: w, font: o.body, weight: 700, size: 3 * u * s, min: 1.7 * u, maxLines: 2, uppercase: true, tracking: 0.12, align: 'center', color: accText }), 1.4 * u * s);
        var shown = via === 'whatsapp' || via === 'sms' ? (digits(o.phone) ? '+' + digits(o.phone) : '') : via === 'link' ? o.link : '';
        if (shown) push(env.text({ id: 'rsvp-contact', name: 'Reply to', text: (via === 'link' ? '' : 'or message ') + shown, x: x, y: 0, w: w, font: o.body, weight: 400, size: 3.2 * u * s, min: 1.6 * u, maxLines: 2, align: 'center', color: ink, balance: true }), 2.4 * u * s);
      } else {
        /* A reply card to write on: accept / decline and blanks. */
        ['Name ______________________', '◯  Joyfully accepts', '◯  Regretfully declines', 'Number attending ____'].forEach(function (t, i) {
          push(env.text({ id: 'rsvp-line-' + (i + 1), name: 'Reply line', text: t, x: x, y: 0, w: w, font: o.body, weight: 400, size: 4 * u * s, min: 2 * u, maxLines: 1, align: 'center', color: ink }), 2.2 * u * s);
        });
      }
      var extras = [];
      if (cal) extras.push([cal, 'Add to calendar', 'qr-calendar']);
      if (mapCode) extras.push([mapCode, 'Directions', 'qr-map']);
      if (extras.length) {
        var sq = Math.max(16 * u, q * 0.52), gap = 8 * u, tot = extras.length * (sq + 2.4 * u) + (extras.length - 1) * gap, ex = (W - tot) / 2, y0 = y + 1.4 * u * s;
        extras.forEach(function (e, i) {
          var t2 = sq + 2.4 * u, xx = ex + i * (t2 + gap);
          out.push(env.rect({ id: e[2] + '-tile', name: e[1] + ' tile', x: xx, y: y0, w: t2, h: t2, fill: '#FFFFFF', radius: 1.2 * u }));
          out.push(env.qr(e[0], { id: e[2], name: e[1] + ' code', x: xx + 1.2 * u, y: y0 + 1.2 * u, w: sq, h: sq, color: '#111111', background: '#FFFFFF', quiet: 4, level: 'L' }));
          var cap = env.text({ id: e[2] + '-caption', name: e[1] + ' caption', text: e[1], x: xx - 3 * u, y: y0 + t2 + 1.2 * u, w: t2 + 6 * u, font: o.body, weight: 700, size: 2.4 * u * s, min: 1.5 * u, maxLines: 1, uppercase: true, tracking: 0.1, align: 'center', color: muted });
          out.push(cap);
          if (i === extras.length - 1) y = cap.y + cap.h + 2 * u * s;
        });
      }
      if (o.foot) push(env.text({ id: 'rsvp-foot', name: 'Note', text: o.foot, x: x, y: 0, w: w, font: o.body, weight: 400, italic: !!o.bodyItalic, size: 3 * u * s, min: 1.6 * u, maxLines: 3, align: 'center', color: muted, balance: true }));
      return { layers: out, h: y };
    }
    var avail = H - top - bottom, s = 1, q = Math.min(36 * u, W * 0.36), res;
    for (var i = 0; i < 30; i++) {
      res = stack(s, q);
      if (res.h <= avail) break;
      if (q > 26 * u) q = Math.max(26 * u, q - (res.h - avail));
      else s *= 0.93;
    }
    var oy = top + Math.max(0, (avail - res.h) / 2);
    res.layers.forEach(function (l) { l.y += oy; });
    page.layers = L.concat(res.layers);
    return page;
  }

  /* ---------- Studio extras: download the .ics, copy the reply link ----------
     events(values) → [{ title, date, time, place, note }]; reply(values) → { via, phone, text, link }. Returns a ui(). */
  function formUi(events, reply) {
    return function (F) {
      var box = document.createElement('div');
      box.className = 'mk-field mk-rsvp-tools';
      box.setAttribute('data-le-help', 'rsvp-tools');
      box.innerHTML = '<span class="mk-label">RSVP and calendar</span><div class="mk-rsvp-row" style="display:flex;flex-wrap:wrap;gap:8px"></div><small class="mk-hint" aria-live="polite"></small>';
      var row = box.querySelector('.mk-rsvp-row'), note = box.querySelector('.mk-hint');
      function btn(label, help, fn) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = label; b.setAttribute('data-le-help', help);
        b.onclick = fn; row.appendChild(b); return b;
      }
      btn('Download calendar file (.ics)', 'rsvp-ics', function () {
        var evs = events(F.values || {}).filter(function (e) { return /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''); });
        if (!evs.length) { note.textContent = 'Add a date first: the calendar file needs one.'; return; }
        var blob = new Blob([ics(evs, { name: evs[0].title })], { type: 'text/calendar;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (String(evs[0].title || 'invitation').replace(/[^\w -]+/g, '').trim().slice(0, 60) || 'invitation') + '.ics';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        note.textContent = evs.length + (evs.length === 1 ? ' event' : ' events') + ' saved to a calendar file on this device. Share it with guests in the chat.';
      });
      btn('Copy reply link', 'rsvp-copy', function () {
        var r = reply(F.values || {}), link = payload(r.via === 'none' ? 'whatsapp' : r.via, r);
        if (!link || r.via === 'calendar') link = wa(r.phone, r.text);
        var done = function () { note.textContent = 'Copied. Paste it under the invitation in your message.'; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { note.textContent = link; });
        else note.textContent = link;
      });
      F.form.parentNode.insertBefore(box, F.form);
      return function () { box.remove(); };
    };
  }

  M.rsvp = { PHONE_RE: PHONE_RE, MAPS: MAPS, CAPTIONS: CAPTIONS, digits: digits, replyText: replyText, wa: wa, sms: sms, parseTime: parseTime, vevent: vevent, ics: ics,
    fold: fold, map: map, payload: payload, card: card, formUi: formUi, addDays: addDaysIso };
  /* Makers that need the kit while registering (the wedding suite) wait for it: files load in any order. */
  (M.rsvpWait || []).splice(0).forEach(function (fn) { try { fn(M.rsvp); } catch (e) { if (window.console) console.warn(e); } });
})();
