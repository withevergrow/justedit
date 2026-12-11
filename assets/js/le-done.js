/* JustEdit: the "done" card shown after a file is saved to the device (docs/DOWNLOADS.md "The done card").
   Replaces the bare "Download started" toast with reassurance and next steps.

   LE.done.show({ name, blob, size, note, share })  → the card element (or null with no name)
       name   the file name the browser saved it as (required)
       blob   Blob or File; enables "Download again" and the system share sheet (navigator.share with files)
       size   bytes, shown beside the name (default blob.size)
       note   one extra plain sentence under the title (optional)
       share  false hides every Share option (a file that must not leave the page)
   LE.done.hide()  LE.done.current()  LE.done.shareLinks(name)  → { email, whatsapp } (the two links, for tests)

   Shows: "Saved to your Downloads folder as <name>", Download again, Share (when the browser can share files), Email,
   WhatsApp and Copy file name. A mailto: or wa.me link cannot carry a file, so both say so and tell the person to
   attach it from Downloads. Only the file NAME is placed in those links, never the file. Nothing is uploaded.
   It sits in a corner, never over the primary controls, goes by itself after 20 seconds (not while hovered or focused)
   and closes with Dismiss or Esc. One card at a time: a new file replaces the old card.
   Tools that download through IT.download (assets/js/app.js) get it for free; the studio and the PDF Studio load this file
   as the "done" module. The document maker and bulk tools: call LE.done.show({ name, blob }) after the download. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.done && LE.done.version) return;
  var d = document, cur = null, timer = 0;

  var CSS = '.le-done{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9000;width:min(380px,calc(100vw - 32px));box-sizing:border-box;padding:12px 14px 14px;border-radius:16px;background:var(--surface,#fff);color:var(--ink,#16181d);border:1px solid var(--line,rgba(0,0,0,.1));box-shadow:var(--shadow-lg,0 8px 28px rgba(0,0,0,.18));font:14px/1.4 var(--font,system-ui,sans-serif);opacity:0;transform:translateY(8px) scale(.98);transition:opacity .16s ease,transform .16s ease}' +
    '.le-done.is-in{opacity:1;transform:none}' +
    '.le-done *{box-sizing:border-box}' +
    '.le-done-head{display:flex;gap:10px;align-items:flex-start}' +
    '.le-done-tick{flex:none;width:22px;height:22px;margin-top:1px;border-radius:50%;background:var(--ok-fill,#1f8a4c) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 20 20\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'2.4\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'m5.5 10.5 3 3 6-6.5\'/%3E%3C/svg%3E") center/20px no-repeat}' +
    '.le-done-t{flex:1;min-width:0;margin:0;font-weight:600;overflow-wrap:anywhere}' +
    '.le-done-t b{font-weight:700}' +
    '.le-done-sz{font-weight:400;color:var(--muted,#5f6673);font-variant-numeric:tabular-nums}' +
    '.le-done-n{margin:4px 0 0 32px;color:var(--muted,#5f6673);font-size:13px}' +
    '.le-done-x{flex:none;min-height:32px;padding:0 10px;border-radius:8px;border:0;background:transparent;color:var(--muted,#5f6673);font:inherit;font-size:13px;cursor:pointer}' +
    '.le-done-row{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0 32px}' +
    '.le-done-row button,.le-done-row a{min-height:36px;padding:0 12px;display:inline-flex;align-items:center;border-radius:8px;border:1px solid var(--line,rgba(0,0,0,.14));background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:500;text-decoration:none;cursor:pointer}' +
    '.le-done-row .le-done-pri{background:var(--primary,#3f67d9);border-color:transparent;color:#fff}' +
    '.le-done button:focus-visible,.le-done a:focus-visible{outline:none;box-shadow:0 0 0 2px var(--surface,#fff),0 0 0 4px var(--primary,#3f67d9)}' +
    '@media (hover:hover){.le-done-row button:hover,.le-done-row a:hover,.le-done-x:hover{background:var(--hover,rgba(0,0,0,.05))}.le-done-row .le-done-pri:hover{background:var(--primary,#3f67d9);filter:brightness(1.08)}}' +
    '@media (max-width:640px){.le-done{right:12px;left:12px;width:auto;bottom:calc(76px + env(safe-area-inset-bottom));padding:10px 12px 12px}.le-done-n,.le-done [data-done=copy]{display:none}.le-done-row{margin-top:8px}}' +   /* phones: a smaller card that covers less of the design */
    '@media (prefers-reduced-motion:reduce){.le-done{transition:none}}';

  /* The text in the active language (docs/I18N.md); the English you pass is the fallback and what English readers see. */
  function tt(k, en) { return global.IT && global.IT.tt ? global.IT.tt(k, en) : en; }
  function saved(name) {
    var p = tt('done.saved', 'Saved to your Downloads folder as {name}').split('{name}');
    return esc(p[0]) + '<b>' + esc(name) + '</b>' + esc(p.slice(1).join('{name}'));
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) {
    if (!(n > 0)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  }
  function style() {
    if (d.getElementById('le-done-css')) return;
    var s = d.createElement('style'); s.id = 'le-done-css'; s.textContent = CSS; d.head.appendChild(s);
  }
  function shareLinks(name) {
    var n = String(name || 'my file');
    var body = 'I saved "' + n + '" with JustEdit. Please attach it from your Downloads folder: the file is not attached to this message.';
    return { email: 'mailto:?subject=' + encodeURIComponent(n) + '&body=' + encodeURIComponent(body), whatsapp: 'https://wa.me/?text=' + encodeURIComponent(body) };
  }
  function mkFile(blob, name) {
    try { return blob instanceof File ? blob : new File([blob], name, { type: blob.type || 'application/octet-stream' }); } catch (e) { return null; }
  }
  function canShare(file) {
    try { return !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; }
  }
  function again(blob, name) {
    if (global.IT && IT.download) { IT.download(blob, name, { quiet: true }); return; }
    var url = URL.createObjectURL(blob), a = d.createElement('a');
    a.href = url; a.download = name; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function copyText(text, btn) {
    function ok() { var t = btn.textContent; btn.textContent = tt('btn.copied', 'Copied!'); setTimeout(function () { if (btn.isConnected) btn.textContent = t; }, 1500); }
    if (navigator.clipboard && global.isSecureContext) { navigator.clipboard.writeText(text).then(ok, function () {}); return; }
    var ta = d.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; d.body.appendChild(ta); ta.select();
    try { d.execCommand('copy'); ok(); } catch (e) {} ta.remove();
  }
  function onKey(e) { if (e.key === 'Escape' && cur) hide(); }
  function hide() {
    clearTimeout(timer);
    var el = cur; cur = null;
    d.removeEventListener('keydown', onKey, true);
    if (!el) return;
    el.classList.remove('is-in');
    try { global.dispatchEvent(new CustomEvent('le-done:hidden')); } catch (e) {}   /* le-pwa.js: the moment an install may be offered */
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
  }

  /* Never over a control: try the four corners (bottom right first) and keep the one that hides the fewest visible buttons,
     links and fields. The page's own sticky footers and action bars are controls too, so they count. */
  function place(el) {
    var vw = global.innerWidth, vh = global.innerHeight, r = el.getBoundingClientRect(), gap = 16;
    var controls = [].slice.call(d.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"]')).filter(function (n) {
      if (el.contains(n)) return false;
      var b = n.getBoundingClientRect();
      if (b.width < 4 || b.height < 4 || b.bottom < 0 || b.top > vh || b.right < 0 || b.left > vw) return false;
      var cs = global.getComputedStyle(n);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    }).map(function (n) { return n.getBoundingClientRect(); });
    var bottom = vw <= 640 ? 76 : gap, top = vw <= 640 ? 64 : 72;
    var cand = [{ r: 1, b: bottom }, { l: 1, b: bottom }, { r: 1, t: top }, { l: 1, t: top }];
    /* a phone's sheet keeps its main button at the bottom: just above it is often free (an estimate, a note) */
    if (vw <= 640) d.querySelectorAll('.pk-footer, [class*="foot"] .btn-primary, .sx-panel-body .btn-primary, .sx-panel-body .btn-gold').forEach(function (n) { var b = n.getBoundingClientRect(); if (b.height && b.top > vh * 0.4 && b.top < vh) cand.push({ r: 1, b: vh - b.top + 8 }); });
    var best = null;
    cand.forEach(function (c) {
      var w = r.width, h = r.height;
      var x = vw <= 640 ? 12 : c.l ? gap : vw - w - gap, y = c.t != null ? c.t : vh - h - c.b;
      var n = controls.filter(function (b) { return b.left < x + w && b.right > x && b.top < y + h && b.bottom > y; }).length;
      if (!best || n < best.n) best = { n: n, c: c };
    });
    var c = best.c;
    el.style.left = vw <= 640 ? '' : c.l ? gap + 'px' : 'auto';
    el.style.right = c.l && vw > 640 ? 'auto' : '';
    if (vw <= 640 && c.t == null) el.style.bottom = c.b + 'px';
    if (c.t != null) { el.style.top = c.t + 'px'; el.style.bottom = 'auto'; }
  }

  function show(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return null;
    style();
    if (cur) { clearTimeout(timer); if (cur.parentNode) cur.parentNode.removeChild(cur); cur = null; }
    var blob = o.blob || null, size = o.size != null ? o.size : (blob && blob.size) || 0;
    var el = d.createElement('div');
    el.className = 'le-done'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('data-le-done', '');
    var L = shareLinks(name);
    var file = o.share === false || !blob ? null : mkFile(blob, name);
    var native = canShare(file);
    var h = '<div class="le-done-head"><span class="le-done-tick" aria-hidden="true"></span><p class="le-done-t" data-done-title>' + saved(name) + (fmt(size) ? ' <span class="le-done-sz">' + fmt(size) + '</span>' : '') + '</p>' +
      '<button type="button" class="le-done-x" data-done="close" aria-label="' + tt('btn.dismiss', 'Dismiss') + '">' + tt('btn.dismiss', 'Dismiss') + '</button></div>';
    if (o.note) h += '<p class="le-done-n">' + esc(o.note) + '</p>';
    h += '<div class="le-done-row">';
    if (blob) h += '<button type="button" data-done="again">' + tt('btn.downloadAgain', 'Download again') + '</button>';
    if (o.share !== false) {
      if (native) h += '<button type="button" class="le-done-pri" data-done="share">' + tt('btn.share', 'Share') + '</button>';
      h += '<a data-done="email" href="' + esc(L.email) + '" title="' + tt('done.emailTip', 'Opens your email app. Attach the file from Downloads.') + '">' + tt('done.email', 'Email') + '</a>' +
        '<a data-done="whatsapp" href="' + esc(L.whatsapp) + '" target="_blank" rel="noopener noreferrer" title="' + tt('done.whatsappTip', 'Opens WhatsApp. Attach the file from Downloads.') + '">' + tt('done.whatsapp', 'WhatsApp') + '</a>';
    }
    h += '<button type="button" data-done="copy">' + tt('btn.copyName', 'Copy file name') + '</button></div>';
    el.innerHTML = h;
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-done]');
      if (!b) return;
      var a = b.getAttribute('data-done');
      if (a === 'close') hide();
      else if (a === 'again') again(blob, name);
      else if (a === 'copy') copyText(name, b);
      else if (a === 'share') { try { navigator.share({ files: [file], title: name }).catch(function () {}); } catch (err) {} }
    });
    function arm() { clearTimeout(timer); timer = setTimeout(hide, (global.innerWidth || 1024) <= 640 ? 8000 : 20000); }   /* on a phone it sits over the design, so it leaves sooner */
    el.addEventListener('mouseenter', function () { clearTimeout(timer); });
    el.addEventListener('focusin', function () { clearTimeout(timer); });
    el.addEventListener('mouseleave', arm);
    try { global.dispatchEvent(new CustomEvent('le-note', { detail: 'done' })); } catch (e) {}   /* one message at a time (app.js) */
    d.body.appendChild(el);
    place(el);
    void el.offsetWidth;
    el.classList.add('is-in');
    cur = el; arm();
    d.addEventListener('keydown', onKey, true);
    return el;
  }

  /* On a phone the card gives way to the next message; with room to spare both can stay. */
  global.addEventListener('le-note', function (e) { if (cur && e.detail !== 'done' && (global.innerWidth || 1024) <= 640) hide(); });
  LE.done = { version: 1, show: show, hide: hide, current: function () { return cur; }, shareLinks: shareLinks };
})(window);
