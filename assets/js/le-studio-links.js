/* JustEdit studio: links on layers. Deferred module 'links' (le-studio-lazy.js: cmds link and unlink, Ctrl+K, and
   P._pdfLinks, which waits for this module when a PDF download has a link). docs/FORMAT-DESIGN.md "Links".
   - layer.link = { url }: a web address, mailto:, tel:, #page-<page id> or one whole {{field}}. LE.Scene.linkOf is the one
     check (le-project.js keeps its own copy for files). What people type is tidied first: example.com becomes https://,
     an @ address mailto:, a phone number tel:.
   - The Link popover (More, right-click, Ctrl+K, the toolbar chip of a linked layer): one undo step per change.
   - PDF downloads: a /Link annotation over every visible linked layer (/URI for addresses, /Dest for pages).
   - LE.studioLinks.boxes(page) lists a page's links in page pixels for Present. Plain data only: nothing here opens a
     link by itself, and every url is checked again (after template fields are filled in) before it is used. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE = window.LE || {};
  var CMDS = P._cmds = P._cmds || {};
  var H = P._hooks = P._hooks || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function C() { return window.LEStudio; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]; }); }
  var ERR_SCHEME = 'Links can start with https://, mailto: or tel:.';
  var ERR_CHARS = 'A link cannot have spaces, quotes or angle brackets in it.';

  /* ---------- What a link is ---------- */
  function strict(v) {
    if (LE.Scene && LE.Scene.linkOf) return LE.Scene.linkOf(v);
    return LE.project && LE.project.linkOf ? LE.project.linkOf(v) : null;
  }
  /* Spaces after the host (a pasted path or query) become %20; a space in the host stays, so the address is refused. */
  function pathSpaces(s) {
    var m = /^((?:\/\/)?[^\/?#]*)([\s\S]*)$/.exec(s);
    return m ? m[1] + m[2].replace(/ /g, '%20') : s;
  }
  /* What was typed or pasted → { url } or { error } (or { empty: true }). Never a scheme other than the safe ones. */
  function fromText(raw) {
    var s = String(raw == null ? '' : raw).replace(/^[\s<"']+|[\s>"']+$/g, '');
    if (!s) return { empty: true };
    if (s.length > 2000) return { error: 'That link is too long (more than 2,000 characters).' };
    if (/^#page-|^\{\{/.test(s)) { var own = strict(s); return own || { error: 'That page or field link is not one this design can use.' }; }
    var m = /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(s);
    var hostPort = m && /^\d{1,5}(?:[\/?#]|$)/.test(m[2]) && m[1].indexOf('.') > 0;   /* example.com:8080/x */
    if (m && !hostPort) {
      var sch = m[1].toLowerCase(), rest = m[2];
      if (sch === 'tel') s = 'tel:' + rest.replace(/[\s ]+/g, '');
      else if (sch === 'mailto') s = 'mailto:' + rest.trim();
      else if (sch === 'http' || sch === 'https') {
        if (!/^\/\//.test(rest)) rest = '//' + rest.replace(/^\/+/, '');
        s = sch + ':' + pathSpaces(rest);
      } else return { error: ERR_SCHEME };
      return strict(s) || { error: /[\s<>"'`\\]/.test(s) ? ERR_CHARS : sch === 'tel' ? 'A phone link is digits and +, such as tel:+441234567890.' : sch === 'mailto' ? 'Write an email address after mailto:, such as mailto:ana@example.com.' : 'Write the whole address, such as https://example.com.' };
    }
    if (/^[^\s@<>"'`\\\/]+@[^\s@<>"'`\\\/]+\.[^\s@<>"'`\\\/.]{2,}$/.test(s)) return strict('mailto:' + s) || { error: ERR_CHARS };
    var digits = s.replace(/\D/g, '');
    if (/^\+?[\d\s ().-]+$/.test(s) && digits.length >= 6 && digits.length <= 20) return strict('tel:' + (s.charAt(0) === '+' ? '+' : '') + digits) || { error: ERR_SCHEME };
    if (/^\/\/[^\/\s]/.test(s)) s = s.slice(2);
    if (/^(?:[^\s\/?#.:@<>"'`\\]+\.)+[^\s\/?#.:@<>"'`\\\d][^\s\/?#.:@<>"'`\\]+(?::\d{1,5})?(?:[\/?#].*)?$/.test(s)) return strict('https://' + pathSpaces(s)) || { error: ERR_CHARS };
    return { error: /[\s<>"'`\\]/.test(s) ? ERR_CHARS : 'That is not a web address, email or phone number. ' + ERR_SCHEME };
  }
  function kindOf(url) {
    if (/^#page-/.test(url)) return 'page';
    if (/^mailto:/i.test(url)) return 'mail';
    if (/^tel:/i.test(url)) return 'tel';
    if (/^\{\{/.test(url)) return 'field';
    return 'web';
  }
  function hostOf(url) {
    var m = /^https?:\/\/([^\/?#]+)/i.exec(url);
    var h = m ? m[1] : url;
    try { h = decodeURIComponent(h); } catch (e) { /* keep as written */ }
    return h.replace(/^www\./i, '').replace(/:\d+$/, '');
  }
  function pagesNow() { var c = C(); return (c && c.S && c.S.project && c.S.project.pages) || []; }
  function pageIdOf(url) { return /^#page-/.test(url) ? url.slice(6) : ''; }
  function pageIndex(url, pages) {
    var id = pageIdOf(url);
    if (!id) return -1;
    pages = pages || pagesNow();
    for (var i = 0; i < pages.length; i++) if (pages[i] && pages[i].id === id) return i;
    return -1;
  }
  /* Plain words for a link: { kind, short (the chip), label (a sentence) }. */
  function describe(url, pages) {
    var k = kindOf(url = String(url || ''));
    if (k === 'web') { var h = hostOf(url); return { kind: k, short: h, label: 'Opens ' + h }; }
    if (k === 'mail') { var a = url.slice(7).split('?')[0]; try { a = decodeURIComponent(a); } catch (e) {} return { kind: k, short: a || 'Email', label: 'Writes an email to ' + (a || 'an address') }; }
    if (k === 'tel') { var n = url.slice(4); return { kind: k, short: n, label: 'Calls ' + n }; }
    if (k === 'page') { var i = pageIndex(url, pages); return { kind: k, short: i >= 0 ? 'Page ' + (i + 1) : 'Page', label: i >= 0 ? 'Goes to page ' + (i + 1) : 'Goes to a page that is no longer in this design' }; }
    return { kind: k, short: url, label: 'Uses the ' + url + ' field' };
  }
  /* The url to use for real: template fields filled in from the page's values (le-variables.js), then checked again. */
  function resolve(url, values) {
    url = String(url || '');
    if (url.indexOf('{{') >= 0) {
      if (!(LE.variables && LE.variables.fillText)) return '';
      var whole = /^\{\{[^{}]*\}\}$/.test(url);
      var filled = LE.variables.fillText(url, values || {}, { missing: 'empty' }).text;
      if (!filled || filled.indexOf('{{') >= 0) return '';
      var r = whole ? fromText(filled) : strict(filled);
      return r && r.url && !/^\{\{/.test(r.url) ? r.url : '';
    }
    var ok = strict(url);
    return ok ? ok.url : '';
  }

  /* ---------- Where the links are on a page (Present and PDF) ---------- */
  function boxOf(l) {
    if (l.type === 'group' || !l.rotation) return { x: l.x, y: l.y, w: l.w, h: l.h };
    var r = l.rotation * Math.PI / 180, cs = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r));
    var w = l.w * cs + l.h * sn, h = l.w * sn + l.h * cs;
    return { x: l.x + l.w / 2 - w / 2, y: l.y + l.h / 2 - h / 2, w: w, h: h };
  }
  /* boxes(page?, { pages? }) → [{ id, x, y, w, h, url, kind, page?, label }] in page pixels, bottom layer first (so the
     last one is on top). page: a page document (the page on screen when left out); pages: the list a #page link points
     into (the design's pages when left out). Hidden layers, adjustment layers, links outside the page, links whose
     field is empty and links to a page not in the list are left out. */
  function boxes(page, o) {
    o = o || {};
    var c = C();
    if (!page && c && c.doc) page = c.doc();
    if (!page || !Array.isArray(page.layers)) return [];
    var pages = o.pages || pagesNow();
    var W = Number(page.width) || 0, Hh = Number(page.height) || 0;
    var by = {};
    page.layers.forEach(function (l) { if (l && l.id) by[l.id] = l; });
    function hidden(l) { var g = 0; while (l && g++ < 20) { if (l.visible === false) return true; l = l.groupId ? by[l.groupId] : null; } return false; }
    /* A group's link goes just under its lowest member, so a member's own link is on top of it wherever the group sits in the list. */
    var at = {};
    page.layers.forEach(function (l, i) {
      if (!l) return;
      at[l.id] = Math.min(at[l.id] == null ? i : at[l.id], i);
      var g = l.groupId, guard = 0;
      while (g && by[g] && guard++ < 20) { at[g] = Math.min(at[g] == null ? Infinity : at[g], i - 1 + 1 / (guard + 1)); g = by[g].groupId; }   /* an outer group under an inner one */
    });
    var order = page.layers.map(function (l, i) { return { l: l, k: l && at[l.id] != null ? at[l.id] : i, i: i }; })
      .sort(function (a, b) { return a.k - b.k || a.i - b.i; }).map(function (x) { return x.l; });
    var out = [];
    order.forEach(function (l) {
      if (!l || !l.link || l.type === 'adjust' || hidden(l)) return;
      var url = resolve(l.link.url, page.values);
      if (!url) return;
      var b = boxOf(l);
      var x0 = Math.max(0, b.x), y0 = Math.max(0, b.y), x1 = Math.min(W, b.x + b.w), y1 = Math.min(Hh, b.y + b.h);
      if (!(x1 - x0 >= 1 && y1 - y0 >= 1)) return;
      var k = kindOf(url), d = describe(url, pages);
      var item = { id: l.id, x: x0, y: y0, w: x1 - x0, h: y1 - y0, url: url, kind: k, label: (l.name ? l.name + ': ' : '') + d.label };
      if (k === 'page') { item.page = pageIndex(url, pages); if (item.page < 0) return; }
      out.push(item);
    });
    return out;
  }

  /* ---------- PDF: link annotations on the bytes both PDF paths make ---------- */
  function hexAscii(s) {
    var a = '';
    Array.from(String(s)).forEach(function (ch) {
      var cp = ch.codePointAt(0);
      a += cp > 0x20 && cp < 0x7f ? ch : encodeURIComponent(ch);
    });
    var hex = '';
    for (var i = 0; i < a.length; i++) hex += ('0' + a.charCodeAt(i).toString(16)).slice(-2);
    return hex;
  }
  function r2(n) { return Math.round(n * 100) / 100; }
  /* pdf(bytes, pageDocs) → bytes with one /Link annotation per link; pageDocs[i] is the design page drawn on PDF page i.
     The /Rect is the layer's upright box scaled by PDF page width / design width, y flipped. A failure keeps the plain PDF. */
  /* Template fields in a link need le-variables.js (it loads on its own when a page with values is drawn; a download
     must not depend on that having happened). */
  function ready(pages) {
    var field = (pages || []).some(function (pg) { return pg && pg.values && (pg.layers || []).some(function (l) { return l && l.link && String(l.link.url || '').indexOf('{{') >= 0; }); });
    if (!field || LE.variables || !(LE.varBoot && LE.varBoot.ready)) return Promise.resolve();
    return LE.varBoot.ready().then(function () {}, function () {});
  }
  function pdf(bytes, pages) {
    var PL = window.PDFLib;
    pages = (pages || []).filter(Boolean);
    return ready(pages).then(function () { tellLeftOut(pages); return pdfNow(PL, bytes, pages); });
  }
  /* A PDF of some pages cannot jump to a page it does not have: say so once, so a missing link is not a surprise. */
  function tellLeftOut(pages) {
    var c = C();
    if (!c || !c.toast || window.LE_AGENT_HEADLESS) return;
    var all = pagesNow(), ids = {};
    pages.forEach(function (pg) { if (pg && pg.id) ids[pg.id] = 1; });
    var out = pages.some(function (pg) {
      return (pg.layers || []).some(function (l) {
        if (!l || !l.link || l.visible === false) return false;
        var id = pageIdOf(String(l.link.url || ''));
        return !!id && !ids[id] && all.some(function (x) { return x && x.id === id; });
      });
    });
    if (out) c.toast('Links to pages that are not in this PDF were left out. Choose All pages to keep them.');
  }
  function pdfNow(PL, bytes, pages) {
    var lists = pages.map(function (pg) { return boxes(pg, { pages: pages }); });
    if (!PL || !lists.some(function (l) { return l.length; })) return Promise.resolve(bytes);
    return PL.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
      var ctx = doc.context, out = doc.getPages();
      lists.forEach(function (list, i) {
        var pg = out[i], d = pages[i];
        if (!pg || !list.length) return;
        var mb = pg.getMediaBox ? pg.getMediaBox() : { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() };
        var sx = mb.width / d.width, sy = mb.height / d.height;
        list.forEach(function (b) {
          var dict = {
            Type: 'Annot', Subtype: 'Link', F: 4, Border: [0, 0, 0],
            Rect: [r2(mb.x + b.x * sx), r2(mb.y + mb.height - (b.y + b.h) * sy), r2(mb.x + (b.x + b.w) * sx), r2(mb.y + mb.height - b.y * sy)],
            Contents: PL.PDFHexString.fromText(b.label.slice(0, 200))
          };
          if (b.kind === 'page') {
            var tp = out[b.page];
            if (!tp) return;
            dict.Dest = [tp.ref, 'Fit'];
          } else dict.A = { Type: 'Action', S: 'URI', URI: PL.PDFHexString.of(hexAscii(b.url)) };
          pg.node.addAnnot(ctx.register(ctx.obj(dict)));
        });
      });
      return doc.save();
    }).catch(function (e) {
      try { console.warn('Links were left out of the PDF:', e && e.message); } catch (er) {}
      return bytes;
    });
  }

  /* ---------- The Link popover ---------- */
  function targets(c) {
    var ids = c.sel();
    return ids.map(c.L).filter(Boolean);
  }
  function anchorFor(c, el) {
    if (el && el.isConnected && el.offsetParent !== null && !(c.E.pop && c.E.pop.contains(el))) return el;
    var q = function (s) { var n = document.querySelector(s); return n && n.offsetParent !== null ? n : null; };
    return q('#sx-tool [data-cmd="link"]:not([hidden])') || q('#sx-mini:not([hidden]) [data-cmd="more"]') || q('#sx-tool [data-cmd="more"]:not([hidden])') || q('#sx-tool [data-cmd="tbMore"]:not([hidden])') || null;
  }
  function ensurePageId(c, i) {
    var p = c.S.project, pg = p && p.pages[i];
    if (!pg) return '';
    if (pg.id && /^[\w:.-]{1,48}$/.test(pg.id)) return pg.id;
    var taken = {};
    p.pages.forEach(function (x) { if (x && x.id) taken[x.id] = 1; });
    var id;
    do { id = 'p' + (i + 1) + '-' + Math.random().toString(36).slice(2, 7); } while (taken[id]);
    pg.id = id;   /* the page keeps it (carryPage); saved with the design */
    if (c.markDirty) c.markDirty();
    return id;
  }
  function apply(c, ids, link) {
    c.batch(function () { c.patch(ids, { link: link }); });
    c.renderToolbar();
    syncBadge();
  }
  function openLink(c, url) {
    var k = kindOf(url);
    if (k === 'page') { var i = pageIndex(url); if (i >= 0) { c.closePop(); c.switchPage(i); } return; }
    var a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener noreferrer';
    a.target = k === 'web' ? '_blank' : '_self';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function openPopover(c, el) {
    var ls = targets(c);
    if (!ls.length) { c.toast('Select something first, then add a link.'); return; }
    if (ls.some(function (l) { return c.scene._locked ? c.scene._locked(l) : l.locked; })) { c.toast('Unlock it first to change its link.'); return; }
    var ids = ls.map(function (l) { return l.id; });
    var urls = ls.map(function (l) { return l.link && l.link.url || ''; });
    var same = urls.every(function (u) { return u === urls[0]; }) ? urls[0] : '';
    var linked = urls.some(Boolean);
    var p = c.S.project, pages = (p && p.pages) || [];
    var curPage = same && kindOf(same) === 'page' ? pageIndex(same) : -1;
    var many = pages.length > 1;
    var pageOpts = many ? pages.map(function (pg, i) {
      return '<option value="' + i + '"' + (i === curPage ? ' selected' : '') + '>Page ' + (i + 1) + (pg && pg.name ? ' · ' + esc(String(pg.name).slice(0, 40)) : '') + (i === p.activePage ? ' (this page)' : '') + '</option>';
    }).join('') : '';
    var shown = same && kindOf(same) !== 'page' ? same : '';
    var html = '<div class="sx-pop-pad sxl">' +
      '<label class="sx-field sxl-field"><span>Web address, email or phone</span>' +
      '<input id="sxl-url" class="sx-input" type="text" inputmode="url" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="2100" placeholder="https://example.com" aria-describedby="sxl-msg" value="' + esc(shown) + '"></label>' +
      (many ? '<label class="sx-field sxl-field"><span>Or a page in this design</span><select id="sxl-page" class="sx-input"><option value="">Choose a page</option>' + pageOpts + '</select></label>' : '') +
      '<p id="sxl-msg" class="sx-note sxl-msg" role="status" aria-live="polite"></p>' +
      (!same && linked ? '<p class="sx-note is-muted sxl-mixed">These have different links. A new link replaces them all.</p>' : '') +
      '<div class="sxl-actions">' +
      (linked ? '<button type="button" class="btn btn-ghost btn-sm sxl-remove">' + c.ic('unlink') + '<span>Remove link</span></button>' : '') +
      (same ? '<button type="button" class="btn btn-ghost btn-sm sxl-open">' + (kindOf(same) === 'page' ? 'Go to page' : 'Open link') + '</button>' : '') +
      '<button type="button" class="btn btn-primary btn-sm sxl-done">' + (linked ? 'Save' : 'Add link') + '</button>' +
      '</div></div>';
    var body = c.openPop(anchorFor(c, el), html, { title: linked ? 'Edit link' : 'Add a link', cls: 'sx-pop-link' });
    var input = body.querySelector('#sxl-url'), select = body.querySelector('#sxl-page'), msg = body.querySelector('#sxl-msg');
    var openB = body.querySelector('.sxl-open'), doneB = body.querySelector('.sxl-done'), removeB = body.querySelector('.sxl-remove');
    var errT = 0;
    function show(text, bad) {
      if (msg.textContent !== (text || '')) msg.textContent = text || '';   /* the same words are not read out again */
      msg.classList.toggle('is-warn', !!bad);
      if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    /* What Done would do: a page, a typed link, nothing, or an error. */
    function pending() {
      if (select && select.value !== '') return { url: '#page-' + ensurePageId(c, Number(select.value)) };
      return fromText(input.value);
    }
    function check(now) {
      clearTimeout(errT);
      if (select && select.value !== '') { show('Goes to page ' + (Number(select.value) + 1) + '.'); return; }
      var r = fromText(input.value);
      if (r.empty) { show(linked ? 'Leave it empty and press Save to remove the link.' : ''); return; }
      if (r.url) { show(describe(r.url).label + (r.url !== input.value.trim() ? ' (' + r.url + ')' : '') + '.'); return; }
      if (now) show(r.error, true);
      else { show(''); errT = setTimeout(function () { if (input.isConnected) show(r.error, true); }, 700); }
    }
    function done() {
      var r = pending();
      if (r.error) { show(r.error, true); try { input.focus(); } catch (e) {} return; }
      c.closePop();
      if (r.empty) {
        if (linked) { apply(c, ids, null); c.toast('Link removed'); }
        return;
      }
      if (r.url === same) return;
      apply(c, ids, { url: r.url });
      c.toast((linked ? 'Link saved: ' : 'Link added: ') + describe(r.url).short);
    }
    input.addEventListener('input', function () { if (select && input.value) select.value = ''; check(false); });
    input.addEventListener('blur', function () { if (input.value.trim()) check(true); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); done(); } });
    if (select) select.addEventListener('change', function () { if (select.value !== '') { input.value = ''; } check(true); });
    doneB.addEventListener('click', done);
    if (removeB) removeB.addEventListener('click', function () { c.closePop(); apply(c, ids, null); c.toast(ids.length > 1 ? 'Links removed' : 'Link removed'); });
    if (openB) openB.addEventListener('click', function () { var u = resolve(same, c.doc().values); if (u) openLink(c, u); else c.toast('This link uses a template field that is empty on this page.'); });
    check(true);
    if (!(c.coarse && c.coarse()) && document.activeElement !== input) try { input.focus({ preventScroll: true }); input.select(); } catch (e) {}
  }
  CMDS.link = function (c, arg, el) { openPopover(c || C(), el); };
  CMDS.unlink = function (c) {
    c = c || C();
    var ls = targets(c).filter(function (l) { return l.link && !(c.scene._locked ? c.scene._locked(l) : l.locked); });
    if (!ls.length) return;
    c.closePop();
    apply(c, ls.map(function (l) { return l.id; }), null);
    c.toast(ls.length > 1 ? 'Links removed' : 'Link removed');
  };

  /* ---------- A linked layer shows it: a chip in the toolbar (with the address) and a badge on the selection box ---------- */
  hook('toolbar-add', function (c, kind, l) {
    if (!l || !l.link || !l.link.url) return '';
    var d = describe(l.link.url);
    return '<button type="button" class="sx-tb sx-tb-chip has-text sxl-chip" data-cmd="link" data-pri="2" aria-haspopup="dialog" aria-label="Link: ' + esc(d.short) + '. Edit link" title="' + esc(d.label) + ' (Ctrl+K)">' +
      c.ic('link') + '<span class="sxl-chip-t">' + esc(d.short) + '</span></button>';
  });
  function syncBadge() {
    var c = C();
    var el = c && c.E && c.E.sceneEl && c.E.sceneEl.querySelector('.le-sel');
    if (!el) return;
    var ls = c.sel().map(c.L).filter(Boolean);
    el.classList.toggle('sxl-linked', ls.length > 0 && ls.every(function (l) { return !!l.link; }));
  }
  hook('select', syncBadge);
  hook('change', syncBadge);
  hook('history', syncBadge);

  /* For Present: boxes(page?, { pages? }) as above; ready(pages?) resolves once template fields in links can be filled. */
  LE.studioLinks = { normalize: fromText, describe: describe, resolve: resolve, boxes: boxes, pdf: pdf, kindOf: kindOf, ready: function (pages) { return ready(pages || pagesNow()); } };
  setTimeout(syncBadge, 0);
})();
