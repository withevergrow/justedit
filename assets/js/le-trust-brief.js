/* JustEdit trust data and the one-page brief for IT teams (a PDF written here, no library).
   One source of truth for: the Private by design panel (le-trust.js), the /privacy-proof/ and /it-teams/ pages,
   scripts/build-it-kit.js (the IT kit zip) and tests/trust.test.js. Pure data and functions: it runs in a page
   (window.LE.trustBrief) and in Node (module.exports). It makes no request of its own.
   Wording rules (docs/SITE.md): describe what the design does; never claim compliance or certification. */
(function (root) {
  'use strict';

  /* BEGIN trust data (JSON: scripts/build-it-kit.js and build-pages.js read this block) */
  var DATA = {
    "version": 1,
    "updated": "2026-11-18",
    "what": "JustEdit is a static web app (HTML, CSS, JavaScript and WebAssembly) for photo, design and PDF work. There is no account, no server-side processing and no upload endpoint: the browser opens, edits and saves every file on the device. It can be installed as a web app and keeps working offline once its files are kept on the device.",
    "where": "In a browser tab or an installed app window on the person's own device. The static files come from justedit.io (object storage behind a content delivery network) or from your own web server. A service worker keeps a copy of the app files so the app opens without a connection.",
    "domains": [
      { "id": "self", "hosts": ["justedit.io", "or your own host"], "feature": "The app itself", "when": "Always: pages, scripts, styles, fonts, icons, templates, photos and on-device AI models. Once kept offline, most are answered from the device.", "block": "Required. Blocking it blocks the app." },
      { "id": "pixabay", "hosts": ["pixabay.com", "cdn.pixabay.com"], "feature": "Stock photo search (Pixabay)", "when": "Only after a person adds their own Pixabay key and searches. The search words go to Pixabay; no file does.", "block": "Safe to block. Pixabay results stop; the built-in photo library still works." },
      { "id": "pexels", "hosts": ["api.pexels.com", "images.pexels.com"], "feature": "Stock photo search (Pexels)", "when": "Only after a person adds their own Pexels key and searches.", "block": "Safe to block. Pexels results stop." },
      { "id": "unsplash", "hosts": ["api.unsplash.com", "images.unsplash.com"], "feature": "Stock photo search (Unsplash)", "when": "Only after a person adds their own Unsplash key and searches.", "block": "Safe to block. Unsplash results stop." },
      { "id": "openverse", "hosts": ["api.openverse.org", "image hosts Openverse lists (for example live.staticflickr.com, upload.wikimedia.org)"], "feature": "Stock photo search (Openverse)", "when": "Only when a person searches Openverse in the stock gallery, and when they import a result from the site that hosts it.", "block": "Safe to block. Openverse results stop or show thumbnails only." },
      { "id": "iconify", "hosts": ["api.iconify.design"], "feature": "Free vector search (Iconify icons)", "when": "Only after a person allows online libraries and types a search in Elements (Illustrations or the Elements search): the search words go to Iconify, and an icon they choose is downloaded from it. No file goes there.", "block": "Safe to block. Iconify icons stop; the built-in icons and illustrations still work." },
      { "id": "maps", "hosts": ["tiles.openfreemap.org", "nominatim.openstreetmap.org", "photon.komoot.io"], "feature": "Maps (Elements › Maps)", "when": "Only after a person allows online maps and opens Maps: map tiles for the area on screen come from OpenFreeMap, and a place they type and search for goes to Nominatim (Photon if Nominatim does not answer). Labels are drawn on the device.", "block": "Safe to block. Maps cannot be drawn; maps already in a design stay as pictures." },
      { "id": "huggingface", "hosts": ["huggingface.co", "*.huggingface.co", "*.hf.co"], "feature": "AI model downloads", "when": "Only when a person starts a tool that needs a model it does not have yet (AI upscale, about 4.9 MB; the object remover, about 28 MB or 208 MB; the photo enhancer at its best quality, about 67 MB; the pet companion's smarter answers, about 23 MB; the largest background remover, about 223 MB). Downloaded once, checked against a SHA-256 hash, then kept on the device.", "block": "Safe to block. The app falls back to the copy on its own site." },
      { "id": "github", "hosts": ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"], "feature": "AI model downloads (release files)", "when": "Allowed for models published as release files. No model in this version downloads from here.", "block": "Safe to block." }
    ],
    "never": "No analytics, advertising, tracking pixels, fonts from other sites, error reporting or telemetry. Files a person opens are never sent anywhere by the app.",
    "links": "Links a person clicks (a provider's sign-up page, a help video) open that site in a new tab, like any link.",
    "headers": [
      ["Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self' https://pixabay.com https://api.pexels.com https://api.openverse.org https://api.unsplash.com https://images.unsplash.com https://api.iconify.design https://huggingface.co https://*.huggingface.co https://*.hf.co https://github.com https://objects.githubusercontent.com https://release-assets.githubusercontent.com https: data: blob:; frame-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; manifest-src 'self'; upgrade-insecure-requests"],
      ["Strict-Transport-Security", "max-age=63072000; includeSubDomains"],
      ["X-Content-Type-Options", "nosniff"],
      ["X-Frame-Options", "DENY"],
      ["Referrer-Policy", "strict-origin-when-cross-origin"],
      ["Permissions-Policy", "camera=(self), microphone=(), geolocation=(self), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(), clipboard-read=(self), clipboard-write=(self), fullscreen=(self), web-share=(self)"]
    ],
    "storage": [
      ["Local storage", "Settings, theme, the first-run choice, and stock photo keys a person adds (key le-stock-keys). Never sent to this site."],
      ["IndexedDB", "Saved designs, PDF drafts, document drafts and client lists. Folders a person adds in Photos (database le-folders): the browser's read-only access to the folder, the file names, and small thumbnails. The photos stay in the folder and are never uploaded."],
      ["Cache Storage", "The offline copy of the app (le-* caches) and downloaded AI models (le-models-v1)."],
      ["Session storage", "Which installed app window is which, for the length of the window."]
    ],
    "control": [
      "Self-host: copy the static files to any HTTPS web server on your intranet. No database, no server code. See the IT kit for MIME types, headers and caching.",
      "Block features at your proxy: block the stock and model hosts above. Stock search stops; model downloads use your own copy of the app's files.",
      "Tighten the Content-Security-Policy on your own copy: remove https: and the provider hosts from connect-src and img-src to switch stock search off in the browser itself.",
      "Install for everyone: Chrome and Edge policy WebAppInstallForceList (not ExtensionInstallForcelist, which is for extensions)."
    ],
    "verify": [
      "Open the browser's developer tools, Network tab, then use the app: requests go only to the app's own site unless a person starts a stock search or a model download.",
      "Open Private by design in either studio: it counts every request since the page loaded, split into app files and other sites.",
      "Load the app, switch the device to airplane mode, and keep working: opening, editing and saving still work."
    ],
    "disclaimer": "This describes how the software is built. It is not a certification or a compliance statement. Your organisation decides whether it meets its own policies."
  };
  /* END trust data */

  /* ---------- Classifying a URL against the data (the live counter uses this) ---------- */
  function hostMatch(host, pattern) {
    if (!host || !pattern || / /.test(pattern)) return false;
    if (pattern.charAt(0) === '*') return host.slice(-(pattern.length - 1)) === pattern.slice(1);
    return host === pattern;
  }
  /* { id, feature } for a host that is not the page's own, or null when the data does not name it. */
  function classify(host) {
    host = String(host || '').toLowerCase();
    for (var i = 1; i < DATA.domains.length; i++) {
      var d = DATA.domains[i];
      for (var j = 0; j < d.hosts.length; j++) if (hostMatch(host, d.hosts[j])) return { id: d.id, feature: d.feature };
    }
    if (/(^|\.)staticflickr\.com$|(^|\.)wikimedia\.org$|(^|\.)flickr\.com$/.test(host)) return { id: 'openverse', feature: 'Stock photo search (Openverse)' };
    return null;
  }
  /* Every concrete host name in the data (no wildcards, no prose): the domain allow list. */
  function hostList() {
    var out = [];
    DATA.domains.forEach(function (d) { d.hosts.forEach(function (h) { if (!/ /.test(h)) out.push(h); }); });
    return out;
  }

  /* ---------- A small PDF writer: one A4 page, Helvetica and Helvetica-Bold, WinAnsi text ---------- */
  /* Advance widths (1/1000 em) of the standard 14 fonts for code points 32..126 (Adobe AFM). */
  var W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var W_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  /* A few characters outside ASCII, as WinAnsi bytes and widths [regular, bold]. */
  var EXTRA = { 0x2013: [150, 556, 556], 0x2014: [151, 1000, 1000], 0x2022: [149, 350, 350], 0x2018: [145, 222, 278], 0x2019: [146, 222, 278], 0x201C: [147, 333, 500], 0x201D: [148, 333, 500], 0xB7: [183, 278, 278], 0xD7: [215, 584, 584], 0x2026: [133, 1000, 1000], 0xA0: [32, 278, 278] };
  function charInfo(ch, bold) {
    var c = ch.charCodeAt(0);
    if (c >= 32 && c <= 126) return [c, (bold ? W_BOLD : W_REG)[c - 32]];
    var e = EXTRA[c];
    if (e) return [e[0], bold ? e[2] : e[1]];
    return [63, bold ? 611 : 556];   /* "?" */
  }
  function textWidth(s, size, bold) { var w = 0; for (var i = 0; i < s.length; i++) w += charInfo(s.charAt(i), bold)[1]; return w * size / 1000; }
  /* A PDF string literal in WinAnsi, with ( ) \ escaped and bytes above 127 as octal escapes. */
  function pdfStr(s, bold) {
    var out = '(';
    for (var i = 0; i < s.length; i++) {
      var b = charInfo(s.charAt(i), bold)[0];
      if (b === 40 || b === 41 || b === 92) out += '\\' + String.fromCharCode(b);
      else if (b > 126) out += '\\' + ('00' + b.toString(8)).slice(-3);
      else out += String.fromCharCode(b);
    }
    return out + ')';
  }
  function wrap(s, size, bold, width) {
    var words = String(s).split(/\s+/), lines = [], line = '';
    /* A word wider than the column on its own (a long host name or CSP token) is cut by characters. */
    function startWith(w) {
      if (textWidth(w, size, bold) <= width) return w;
      var cut = '';
      for (var i = 0; i < w.length; i++) { if (cut && textWidth(cut + w.charAt(i), size, bold) > width) { lines.push(cut); cut = ''; } cut += w.charAt(i); }
      return cut;
    }
    words.forEach(function (w) {
      if (!w) return;
      var t = line ? line + ' ' + w : w;
      if (line && textWidth(t, size, bold) <= width) line = t;
      else { if (line) lines.push(line); line = startWith(w); }
    });
    if (line) lines.push(line);
    return lines;
  }
  function num(n) { return (Math.round(n * 100) / 100).toString(); }

  /* Lays the brief out at a given body size; returns { ops, bottom }. Coordinates are PDF points, origin bottom left. */
  function layout(opts, size) {
    var PW = 595.28, PH = 841.89, M = 40, X = M, CW = PW - 2 * M;
    var ops = [], y = PH - M;
    var lead = size * 1.32;
    var gray = '0.32 0.32 0.32', ink = '0.08 0.08 0.08', lapis = '0.247 0.404 0.851', green = '0.004 0.427 0.235';
    function text(s, x, yy, sz, bold, color) { ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + num(sz) + ' Tf ' + (color || ink) + ' rg ' + num(x) + ' ' + num(yy) + ' Td ' + pdfStr(s, bold) + ' Tj ET'); }
    function rule(yy, color) { ops.push((color || '0.85 0.85 0.85') + ' RG 0.6 w ' + num(X) + ' ' + num(yy) + ' m ' + num(X + CW) + ' ' + num(yy) + ' l S'); }
    function para(s, x, w, sz, bold, color) { wrap(s, sz, bold, w).forEach(function (l) { y -= sz * 1.32; text(l, x, y, sz, bold, color); }); }
    function heading(s) { y -= size * 1.0; text(s.toUpperCase(), X, y - size * 1.1, size * 0.86, true, lapis); y -= size * 1.5; }

    /* Title band */
    ops.push(lapis + ' rg ' + num(X) + ' ' + num(y - 4) + ' 4 22 re f');
    text('JustEdit: a one-page brief for IT teams', X + 12, y + 4, 17, true);
    y -= 14;
    text('What the app is, where it runs, which domains it contacts and when, its headers, its storage, and how to control it.', X + 12, y - 2, size * 0.92, false, gray);
    y -= 12;
    rule(y);

    heading('What it is');
    para(DATA.what, X, CW, size);
    heading('Where it runs');
    para(DATA.where, X, CW, size);
    y -= size * 0.3;
    para(DATA.never, X, CW, size, true, green);

    heading('Domains it can contact, and when');
    var C1 = 128, C2 = 250, C3 = CW - C1 - C2, pad = 8, sm = size * 0.92;
    y -= 2;
    text('Domains', X, y - sm, sm, true, gray); text('When', X + C1, y - sm, sm, true, gray); text('If you block it', X + C1 + C2, y - sm, sm, true, gray);
    y -= sm * 1.6;
    rule(y);
    DATA.domains.forEach(function (d) {
      var a = wrap(d.hosts.join(', '), sm, true, C1 - pad), b = wrap(d.feature + '. ' + d.when, sm, false, C2 - pad), c = wrap(d.block, sm, false, C3);
      var n = Math.max(a.length, b.length, c.length), top = y;
      for (var i = 0; i < n; i++) {
        var yy = top - sm * 1.3 * (i + 1);
        if (a[i]) text(a[i], X, yy, sm, true);
        if (b[i]) text(b[i], X + C1, yy, sm, false);
        if (c[i]) text(c[i], X + C1 + C2, yy, sm, false, gray);
      }
      y = top - sm * 1.3 * n - 4;
      rule(y, '0.92 0.92 0.92');
    });
    y -= 2;
    para(DATA.links, X, CW, sm, false, gray);

    heading('Security headers on justedit.io');
    var hk = 132;
    DATA.headers.forEach(function (h) {
      var lines = wrap(h[1], sm * 0.94, false, CW - hk), top = y;
      text(h[0], X, top - sm, sm * 0.94, true);
      lines.forEach(function (l, i) { text(l, X + hk, top - sm - i * sm * 1.22, sm * 0.94, false, gray); });
      y = top - sm * 1.22 * lines.length - 2;
    });

    heading('Storage on the device');
    DATA.storage.forEach(function (s) {
      var lines = wrap(s[1], sm, false, CW - hk), top = y;
      text(s[0], X, top - sm, sm, true);
      lines.forEach(function (l, i) { text(l, X + hk, top - sm - i * sm * 1.3, sm, false); });
      y = top - sm * 1.3 * lines.length - 1;
    });

    /* Two columns: how to control it, how to verify it. */
    var half = (CW - 18) / 2, X2 = X + half + 18;
    y -= size;
    text('SELF-HOST OR BLOCK FEATURES', X, y - size * 1.1, size * 0.86, true, lapis);
    text('HOW TO VERIFY', X2, y - size * 1.1, size * 0.86, true, lapis);
    y -= size * 1.5;
    var y0 = y;
    DATA.control.forEach(function (s) { y -= 1; var ln = wrap(s, sm, false, half - 10); text('•', X, y - sm * 1.3, sm, true, lapis); ln.forEach(function (l) { y -= sm * 1.3; text(l, X + 10, y, sm); }); });
    var yLeftEnd = y;
    y = y0;
    DATA.verify.forEach(function (s, k) { y -= 1; var ln = wrap(s, sm, false, half - 14); text(String(k + 1) + '.', X2, y - sm * 1.3, sm, true, lapis); ln.forEach(function (l) { y -= sm * 1.3; text(l, X2 + 14, y, sm); }); });
    y = Math.min(y, yLeftEnd) - 8;

    rule(y);
    y -= 2;
    para(DATA.disclaimer, X, CW, sm, false, gray);
    var foot = 'Kit for IT teams: justedit.io/it-teams/ ' + String.fromCharCode(0xB7) + ' See it live: justedit.io/privacy-proof/' + (opts.date ? ' ' + String.fromCharCode(0xB7) + ' Generated ' + opts.date : '') + (opts.origin ? ' from ' + opts.origin : '');
    para(foot, X, CW, sm * 0.92, false, gray);
    return { ops: ops, bottom: y };
  }

  /* The brief as PDF bytes (Uint8Array). opts: { date: 'YYYY-MM-DD', origin: 'https://…' }. Always one page: the
     body size steps down until everything fits above the bottom margin. */
  function briefPdf(opts) {
    opts = opts || {};
    var L = null;
    for (var size = 9; size >= 6.4; size -= 0.2) { L = layout(opts, size); if (L.bottom >= 36) break; }
    var content = L.ops.join('\n');
    var objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
      '<< /Title (JustEdit: a one-page brief for IT teams) /Producer (JustEdit, in the browser) >>'
    ];
    var out = '%PDF-1.4\n%âãÏÓ\n', offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offs.forEach(function (o) { out += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 7 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    var bytes = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return bytes;
  }

  var api = { DATA: DATA, classify: classify, hostList: hostList, briefPdf: briefPdf, textWidth: textWidth };
  if (root) { var LE = root.LE = root.LE || {}; LE.trustBrief = api; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
