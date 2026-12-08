/* JustEdit studio: find and replace text on every page (Replace all › Text). Deferred module 'findtext'
   (le-studio-lazy.js: cmd findText; Ctrl+F / Ctrl+H load it). The tab lives in the colour module's Replace all panel
   (P.replace calls P._textTab); changes go through P._applyAcross, so Replace all on many pages is one undo step.
   Plain text search only: what is typed is matched as written (no patterns). docs/PANEL-UX.md "Find and replace text". */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var CMDS = P._cmds = P._cmds || {};
  var H = P._hooks = P._hooks || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  var SNIP = 60;          /* characters in a match's preview line */
  var PRE = 12;           /* at most this many characters before the match, so the match stays in view on a narrow row */
  var FIRST_ROWS = 60;    /* rows drawn at first; Show more adds MORE_ROWS (the counts always cover every match) */
  var MORE_ROWS = 200;
  var UF = (function () { try { new RegExp('.', 'u'); return 'u'; } catch (e) { return ''; } })();
  var WORD = (function () { try { return new RegExp('[\\p{L}\\p{N}_]', 'u'); } catch (e) { return /[A-Za-z0-9_À-ɏЀ-ӿ]/; } })();
  var FIELD_RE = /\{\{[^{}]*\}\}/g;
  /* What was typed stays for the session, so Ctrl+F reopens on the last search. rTouched: Replace with was used, so an
     empty Replace with means "replace with nothing" (until then the buttons wait for text). fresh: nothing typed since the
     last change, so Ctrl+Z in the fields undoes that change. */
  var MEM = { q: '', r: '', cs: false, ww: false, fields: false, scope: 'all', cur: -1, focusAt: -1, hitAt: 0, rTouched: false, fresh: false };
  var LIVE = null;        /* the tab on screen: { list, refresh } */
  var TX = null;          /* text layers of every page, rebuilt after an edit, an undo or a page change */

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function isWord(ch) { return !!ch && WORD.test(ch); }

  /* Every non-overlapping match of the search in a text: [[start, end], ...]. */
  function finder(st) {
    if (!st.q) return null;
    var re;
    try { re = new RegExp(escRe(st.q), 'g' + (st.cs ? '' : 'i') + UF); } catch (e) { re = new RegExp(escRe(st.q), 'g' + (st.cs ? '' : 'i')); }
    return function (text) {
      var out = [], m, guard = 0;
      text = String(text || '');
      re.lastIndex = 0;
      while ((m = re.exec(text)) && guard++ < 5000) {
        var a = m.index, b = a + m[0].length;
        if (!m[0].length) { re.lastIndex++; continue; }
        /* Not a whole word: look again from the next character, so "a-a" in "ba-a-a" still finds the one at the end. */
        if (st.ww && (isWord(text.charAt(a - 1)) || isWord(text.charAt(b)))) { re.lastIndex = a + 1; continue; }
        out.push([a, b]);
      }
      return out;
    };
  }
  function fieldRanges(text) {
    var out = [], m;
    FIELD_RE.lastIndex = 0;
    while ((m = FIELD_RE.exec(text))) out.push([m.index, m.index + m[0].length]);
    return out;
  }
  function inField(fr, a, b) { return fr.some(function (f) { return a < f[1] && b > f[0]; }); }

  /* Which text layers sit in a chart (their words are the chart's data) and which are locked (themselves or a group above). */
  function classify(d) {
    var by = {}, chart = {}, locked = {};
    (d.layers || []).forEach(function (l) { by[l.id] = l; });
    (d.layers || []).forEach(function (l) {
      var g = l, n = 0, lk = !!l.locked, ch = false;
      while (g && g.groupId && n++ < 16) { g = by[g.groupId]; if (!g) break; if (g.locked) lk = true; if (g.chart) ch = g.id; }
      if (ch) chart[l.id] = ch;
      if (lk) locked[l.id] = true;
    });
    return { chart: chart, locked: locked };
  }
  function pageDoc(c, i) { var p = c.S.project; return i === p.activePage ? c.doc() : p.pages[i]; }
  function pageLabel(c, i) {
    var pg = c.S.project.pages[i] || {};
    var nm = String(pg.name || '').trim();
    return 'Page ' + (i + 1) + (nm ? ' · ' + nm : '');
  }
  /* A page's identity that survives a page being moved: the pages module's key, else its id, else where it is. */
  function pageKey(p, i) { var pg = p.pages[i] || {}; return pg._k || pg.id || ('#' + i); }

  /* The text of every page, read once and kept until something changes (typing in Find only runs the search over it). */
  function texts(c) {
    if (TX && TX.project === c.S.project && TX.active === c.S.project.activePage && TX.n === c.S.project.pages.length) return TX;
    var p = c.S.project;
    var qrMap = (c.studio() || {}).qr || {};
    var out = { project: p, active: p.activePage, n: p.pages.length, list: [] };
    p.pages.forEach(function (pg, i) {
      var d = pageDoc(c, i);
      if (!d || !d.layers) return;
      var k = classify(d);
      d.layers.forEach(function (l) {
        var qr = l.qr || qrMap[l.id];
        if (qr && typeof qr.text === 'string') { out.list.push({ page: i, id: l.id, qr: qr.text }); return; }
        if (l.type !== 'text' || typeof l.text !== 'string') return;
        out.list.push({ page: i, id: l.id, text: l.text, locked: !!k.locked[l.id], chart: k.chart[l.id] || '' });
      });
    });
    TX = out;
    return out;
  }
  function stale() { TX = null; }

  /* All matches: { hits: [{ page, id, start, end, text, locked, field, same }], chartN, qrN }. */
  function scan(c, st) {
    var out = { hits: [], chartN: 0, qrN: 0 };
    var f = finder(st);
    if (!f || !c.S.project) return out;
    var p = c.S.project;
    var charts = {};
    texts(c).list.forEach(function (t) {
      if (st.scope === 'page' && t.page !== p.activePage) return;
      if (t.qr != null) { if (f(t.qr).length) out.qrN++; return; }
      var ms = f(t.text);
      if (!ms.length) return;
      if (t.chart) { charts[t.page + ':' + t.chart] = 1; return; }
      var fr = fieldRanges(t.text);
      ms.forEach(function (m) {
        out.hits.push({ page: t.page, id: t.id, start: m[0], end: m[1], text: t.text, locked: t.locked, field: inField(fr, m[0], m[1]),
          same: t.text.slice(m[0], m[1]) === st.r });
      });
    });
    out.chartN = Object.keys(charts).length;
    return out;
  }
  function changeable(st, h) { return !h.locked && (!h.field || st.fields) && !h.same; }
  /* Buttons that change text wait until there is something to put in, or Replace with was used on purpose. */
  function ready(st) { return !!st.q && (!!st.r || st.rTouched); }

  /* The change itself, as an applyAcross transform.
     one: { page, id, start } replaces only that match. only: { page: { id: 1 } } limits Replace all to the rows shown. */
  function transformer(c, st, one, only, tally) {
    var f = finder(st);
    var p = c.S.project;
    return function (d) {
      var i = p.pages.indexOf(d);
      if (i < 0) i = p.activePage;   /* the open page arrives as a fresh copy of the scene */
      if (one && i !== one.page) return null;
      if (only && !only[i]) return null;
      var x = JSON.parse(JSON.stringify(d));
      var k = classify(x), n = 0, key = pageKey(p, i);
      x.layers.forEach(function (l) {
        if (l.type !== 'text' || typeof l.text !== 'string' || k.chart[l.id]) return;
        if (one ? l.id !== one.id : k.locked[l.id]) return;
        if (only && !only[i][l.id]) return;
        var ms = f(l.text);
        if (!ms.length) return;
        var fr = fieldRanges(l.text);
        var outT = '', last = 0, c0 = 0;
        ms.forEach(function (m) {
          if (one && m[0] !== one.start) return;
          if (!one && !st.fields && inField(fr, m[0], m[1])) return;
          if (l.text.slice(m[0], m[1]) === st.r) return;
          outT += l.text.slice(last, m[0]) + st.r;
          last = m[1];
          c0++;
        });
        if (!c0) return;
        var was = l.text;
        l.text = outT + l.text.slice(last);
        tally.changes.push({ key: key, id: l.id, before: was, after: l.text });
        n += c0;
      });
      if (!n) return null;
      tally.n += n;
      tally.pages[i] = 1;
      return x;
    };
  }
  function applier(c) {
    var apply = P._applyAcross || (P._replaceKit && P._replaceKit.applyAcross);
    if (!apply) c.toast('Replace is still loading. Try again in a moment.');
    return apply;
  }
  function run(c, st, one, only) {
    var apply = applier(c);
    var tally = { n: 0, pages: {}, changes: [] };
    if (!apply) return { n: 0, pages: 0, changes: [] };
    apply(c, transformer(c, st, one, only, tally), 'text');
    stale();
    if (c.scene && c.scene._mark) c.scene._mark();   /* curved and poster type are measured again as they redraw */
    var top = apply.top ? apply.top(c) : null;
    return { n: tally.n, pages: Object.keys(tally.pages).length, changes: tally.changes, rec: tally.n ? top : null };
  }
  /* The toast's Undo. While the change is still the newest step it is a plain undo (so Redo works); after a page change
     or other edits it changes the text back wherever it still reads as replaced (a new step of its own). */
  function undoChange(c, r) {
    var apply = applier(c);
    if (!apply) return;
    if (r.rec && apply.top && apply.top(c) === r.rec) { c.scene.undo(); return; }
    var by = {};
    r.changes.forEach(function (ch) { by[ch.key + '\n' + ch.id] = ch; });
    var p = c.S.project, n = 0;
    apply(c, function (d) {
      var i = p.pages.indexOf(d);
      if (i < 0) i = p.activePage;
      var key = pageKey(p, i), x = null;
      (d.layers || []).forEach(function (l, k) {
        var ch = by[key + '\n' + l.id];
        if (!ch || l.text !== ch.after) return;
        x = x || JSON.parse(JSON.stringify(d));
        x.layers[k].text = ch.before;
        n++;
      });
      return x;
    }, 'text');
    stale();
    if (c.scene && c.scene._mark) c.scene._mark();
    c.toast(n ? 'Changed back.' : 'Nothing to change back: that text was edited since.');
  }

  /* ---------- On the canvas: go to a match ---------- */
  function reveal(c, id) {
    var s = c.scene, r = s.screenRect && s.screenRect(id);
    var host = c.E.sceneEl;
    if (!r || !host || !s.view || !s.setView) return;
    var hr = host.getBoundingClientRect();
    var bottom = hr.bottom;
    var pan = c.E.panel;
    if (c.isPhone() && pan && !pan.hidden) { var pr = pan.getBoundingClientRect(); if (pr.top > hr.top + 80) bottom = Math.min(bottom, pr.top); }
    var pad = 24;
    var inside = r.left >= hr.left + 4 && r.right <= hr.right - 4 && r.top >= hr.top + 4 && r.bottom <= bottom - 4;
    if (inside) return;
    var v = s.view();
    var cx = (hr.left + hr.right) / 2, cy = (hr.top + bottom) / 2;
    var dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    if (r.width > hr.width - pad * 2 || r.height > bottom - hr.top - pad * 2) { dx = cx - (r.left + r.width / 2); dy = (hr.top + pad) - r.top; }
    s.setView(v.zoom, v.panX + dx, v.panY + dy);
    c.S.autoFit = false;
  }
  function flash(c, id) {
    var host = c.E.sceneEl, r = c.scene.screenRect && c.scene.screenRect(id);
    if (!host || !r) return;
    var hr = host.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'sx-ft-flash';
    f.setAttribute('aria-hidden', 'true');
    f.style.left = Math.round(r.left - hr.left - 6) + 'px';
    f.style.top = Math.round(r.top - hr.top - 6) + 'px';
    f.style.width = Math.round(r.width + 12) + 'px';
    f.style.height = Math.round(r.height + 12) + 'px';
    host.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1200);
  }
  function go(c, h) {
    var p = c.S.project;
    if (!p) return;
    if (h.page !== p.activePage) c.cmd('page:' + h.page);
    var done = function () {
      if (!c.L(h.id)) return;
      c.scene.select([h.id]);
      reveal(c, h.id);
      requestAnimationFrame(function () { flash(c, h.id); });
      if (c.isPhone() && c.sheet) c.sheet('peek');
    };
    requestAnimationFrame(done);
  }

  /* ---------- The tab ---------- */
  /* A match's preview: at most PRE characters before it and the rest of SNIP after it. html: with <mark>; else plain. */
  function snippet(c, text, a, b, plain) {
    function flat(s) { return s.replace(/\s+/g, ' '); }
    var esc = plain ? function (s) { return s; } : c.esc;
    var mid = text.slice(a, b), cut = '';
    if (mid.length > SNIP) { mid = mid.slice(0, SNIP - 1); cut = '…'; }
    var room = Math.max(0, SNIP - mid.length);
    var preN = Math.min(a, PRE, room);
    var postN = Math.min(text.length - b, room - preN);
    var pre = text.slice(a - preN, a), post = text.slice(b, b + postN);
    var m = esc(flat(mid)) + cut;
    var p0 = (a - preN > 0 ? '…' : '') + esc(flat(pre)), p1 = esc(flat(post)) + (b + postN < text.length ? '…' : '');
    if (plain) return p0 + m + p1;
    /* In a narrow row the text after the match gives way first, then the text before it (cut on its left), never the match. */
    /* (a space at the end of the part before the match is kept as a no-break space: the left-to-right cut would drop it) */
    return (p0 ? '<span class="sx-ft-pre"><span dir="ltr">' + p0.replace(/ $/, ' ') + '</span></span>' : '') + '<mark>' + m + '</mark>' + (p1 ? '<span class="sx-ft-post">' + p1 + '</span>' : '');
  }

  P._textTab = function (c, body, o) {
    var pk = LE.pk;
    var st = MEM;
    var multi = c.S.project.pages.length > 1;
    if (!multi) st.scope = 'all';
    stale();
    var bar = body.querySelector('.sx-sticky') || body;
    var box = c.h('<div class="sx-ft-fields"></div>');
    bar.appendChild(box);
    var find = pk.search(box, { placeholder: 'Find text', label: 'Find', value: st.q, debounce: 90, help: 'color.replace.text',
      onInput: function (v) {
        var was = st.q;
        st.q = v; st.cur = -1; st.fresh = false;
        refresh();
        /* On a phone the list sits under the fields: give it the room once there is something to list. */
        if (v && !was && c.isPhone() && c.sheet && c.sheet() !== 'full') c.sheet('full');
      } });
    find.el.classList.add('sx-ft-find');
    find.input.addEventListener('input', function () { st.fresh = false; });
    var rep = c.h('<input type="text" class="sx-input sx-ft-rep" placeholder="Replace with" aria-label="Replace with" autocomplete="off" spellcheck="false" enterkeyhint="done">');
    rep.value = st.r;
    box.appendChild(rep);
    rep.addEventListener('input', function () { st.r = rep.value; st.rTouched = true; st.fresh = false; refresh(); });
    rep.addEventListener('focus', function () { if (!st.rTouched) { st.rTouched = true; refresh(); } });
    /* The count stays in view with the fields (the details and the list scroll under them). */
    var sum = c.h('<div class="sx-ft-sum" role="status" aria-live="polite"></div>');
    bar.appendChild(sum);
    [find.input, rep].forEach(function (inp) {
      inp.addEventListener('keydown', function (e) {
        var mod = e.ctrlKey || e.metaKey;
        var k = String(e.key || '').toLowerCase();
        /* Straight after a change, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y here undo and redo it (the field itself has nothing to undo). */
        if (mod && !e.altKey && st.fresh && (k === 'z' || k === 'y')) {
          e.preventDefault();
          c.cmd(k === 'y' || e.shiftKey ? 'redo' : 'undo');
          return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (mod) { all(); return; }
        step(e.shiftKey ? -1 : 1);
      });
    });

    var opts = c.h('<div class="sx-ft-opts"></div>');
    body.appendChild(opts);
    var items = [
      { id: 'cs', label: 'Match case', help: 'color.replace.text.case' },
      { id: 'ww', label: 'Whole words', help: 'color.replace.text.words' }
    ];
    if (multi) items.push({ id: 'page', label: 'This page only', help: 'color.replace.text.scope' });
    items.push({ id: 'fields', label: 'Include fields', help: 'color.replace.text.fields' });
    var chips = pk.chips(opts, items, { multi: true, scroll: false, label: 'Find options',
      value: ['cs', 'ww', 'fields'].filter(function (k) { return st[k]; }).concat(st.scope === 'page' ? ['page'] : []),
      onChange: function (v) {
        st.cs = v.indexOf('cs') >= 0; st.ww = v.indexOf('ww') >= 0; st.fields = v.indexOf('fields') >= 0;
        if (multi) st.scope = v.indexOf('page') >= 0 ? 'page' : 'all';
        st.cur = -1; refresh();
      } });
    var fieldChip = chips.el.querySelector('[data-id="fields"]');
    var note = c.h('<div class="sx-ft-note"></div>');
    body.appendChild(note);
    var list = c.h('<div class="sx-ft-list" role="list" aria-label="Matches"></div>');
    body.appendChild(list);
    var foot = pk.footer(body, { label: 'Replace all', icon: 'check', onClick: function () { all(); } });
    foot.el.classList.add('sx-ft-foot');
    var res = { hits: [] };
    var limit = FIRST_ROWS;

    function visible() { return res.hits; }
    function rowEls() { return [].slice.call(list.querySelectorAll('.sx-ft-hit')); }
    function mark(i) {
      rowEls().forEach(function (b) { var on = +b.getAttribute('data-i') === i; b.classList.toggle('is-on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    }
    function step(dir) {
      var hs = visible();
      if (!hs.length) return;
      st.cur = st.cur < 0 ? (dir > 0 ? 0 : hs.length - 1) : (st.cur + dir + hs.length) % hs.length;
      if (st.cur >= limit) { limit = st.cur + 1; draw(); }
      mark(st.cur);
      var b = list.querySelector('.sx-ft-hit[data-i="' + st.cur + '"]');
      if (b) b.scrollIntoView({ block: 'nearest' });
      go(c, hs[st.cur]);
    }
    function done(r, msg) {
      st.cur = -1;
      st.fresh = true;
      c.toast(msg, { action: { label: 'Undo', fn: function () { undoChange(c, r); } } });
    }
    function all() {
      if (!st.q) return;
      var hs = visible().filter(function (h) { return changeable(st, h); });
      if (!hs.length) { c.toast(visible().length ? 'Nothing to change: the matches are locked, in fields or already the same.' : 'No matches to replace.'); return; }
      if (!ready(st)) { rep.focus(); return; }
      /* Exactly what the list shows: those pages and layers. */
      var only = {};
      hs.forEach(function (h) { (only[h.page] = only[h.page] || {})[h.id] = 1; });
      var r = run(c, st, null, only);
      if (!r.n) { refresh(); return; }
      done(r, (st.r ? 'Replaced ' : 'Deleted ') + plural(r.n, 'match', 'matches') + (r.pages > 1 ? ' on ' + r.pages + ' pages.' : '.'));
      st.focusAt = -2;   /* back to Find after the panel redraws */
      c.renderPanel(true);
    }
    function one(h, i) {
      if (!ready(st)) { rep.focus(); return; }
      /* The list can be a step behind the design (an edit while typing): check the text is still what the row shows. */
      stale();
      var now = null;
      texts(c).list.forEach(function (t) { if (t.page === h.page && t.id === h.id) now = t; });
      var r = now && now.text === h.text ? run(c, st, { page: h.page, id: h.id, start: h.start }, null) : { n: 0 };
      if (!r.n) { refresh(); c.toast('That text changed. The list is up to date now.'); return; }
      done(r, (st.r ? 'Replaced' : 'Deleted') + ' 1 match on page ' + (h.page + 1) + '.');
      st.focusAt = i;    /* the next match now sits in this row */
      c.renderPanel(true);
    }

    function draw() {
      var hs = res.hits, active = c.S.project.activePage, rd = ready(st);
      var perPage = {};
      hs.forEach(function (h) { perPage[h.page] = (perPage[h.page] || 0) + 1; });
      var seen = {};
      var html = '', lastPage = -1, shown = Math.min(hs.length, limit);
      for (var i = 0; i < shown; i++) {
        var h = hs[i];
        if (h.page !== lastPage) {
          if (lastPage >= 0) html += '</div></div>';
          lastPage = h.page;
          html += '<div class="sx-ft-group" role="listitem"><div class="sx-ft-page"><span>' + c.esc(pageLabel(c, h.page)) + (h.page === active && multi ? ' <small>open</small>' : '') + '</span><span class="sx-count">' + perPage[h.page] + '</span></div><div class="sx-ft-rows" role="list">';
        }
        seen[h.page] = (seen[h.page] || 0) + 1;
        var badges = (h.locked ? '<span class="sx-ft-badge is-lock">' + c.ic('lock') + 'Locked</span>' : '') + (h.field ? '<span class="sx-ft-badge is-field" title="Inside a template field such as {{name}}">Field</span>' : '');
        var name = 'Match ' + seen[h.page] + ' of ' + perPage[h.page] + ' on ' + pageLabel(c, h.page) + ': ' + snippet(c, h.text, h.start, h.end, true) + (h.locked ? ' (locked)' : '') + (h.field ? ' (template field)' : '');
        var oneBtn = '';
        if (rd) {
          var off = h.locked || h.same || (h.field && !st.fields);
          var why = h.locked ? 'Locked: unlock it to change it' : h.same ? 'Already the same' : off ? 'Inside a template field: turn on Include fields to change it' : '';
          oneBtn = '<button type="button" class="btn btn-ghost btn-sm sx-ft-one" data-i="' + i + '"' + (off ? ' disabled title="' + c.esc(why) + '"' : '') +
            ' aria-label="' + c.esc((st.r ? 'Replace' : 'Delete') + ' match ' + seen[h.page] + ' on ' + pageLabel(c, h.page)) + '">Replace</button>';
        }
        html += '<div class="sx-ft-row" role="listitem"><button type="button" class="sx-ft-hit" data-i="' + i + '" aria-label="' + c.esc(name) + '"><span class="sx-ft-snip">' + snippet(c, h.text, h.start, h.end) + '</span>' + (badges ? '<span class="sx-ft-meta">' + badges + '</span>' : '') + '</button>' + oneBtn + '</div>';
      }
      if (lastPage >= 0) html += '</div></div>';
      if (hs.length > shown) html += '<button type="button" class="btn btn-ghost sx-ft-more">Show ' + Math.min(MORE_ROWS, hs.length - shown) + ' more (' + (hs.length - shown) + ' not shown)</button>';
      list.innerHTML = html;
      if (st.cur >= 0) mark(st.cur);
    }
    list.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t || !list.contains(t)) return;
      if (t.classList.contains('sx-ft-more')) { limit += MORE_ROWS; draw(); var nx = list.querySelector('.sx-ft-hit[data-i="' + (limit - MORE_ROWS) + '"]'); if (nx) nx.focus(); return; }
      var i = +t.getAttribute('data-i'), h = res.hits[i];
      if (!h) return;
      if (t.classList.contains('sx-ft-one')) { one(h, i); return; }
      st.cur = i; st.hitAt = Date.now(); mark(i); go(c, h);
    });

    function refresh() {
      res = scan(c, st);
      var hs = res.hits;
      var ok = hs.filter(function (h) { return changeable(st, h); });
      var locked = hs.filter(function (h) { return h.locked; }).length;
      var fields = hs.filter(function (h) { return h.field && !h.locked; }).length;
      var pages = {};
      hs.forEach(function (h) { pages[h.page] = 1; });
      var np = Object.keys(pages).length;
      var rd = ready(st);
      if (fieldChip) fieldChip.hidden = !fields && !st.fields;
      /* the count (with the fields) */
      var s;
      if (!st.q) s = '<b>Type a word, a price or a date</b> to find it' + (multi && st.scope !== 'page' ? ' on every page.' : ' on this page.');
      else if (!hs.length) s = '<b>No matches for “' + c.esc(st.q) + '”</b>' + (st.scope === 'page' && multi ? ' on this page.' : '.');
      else s = '<b>' + plural(hs.length, 'match', 'matches') + (multi && st.scope !== 'page' ? ' on ' + plural(np, 'page') : st.scope === 'page' && multi ? ' on this page' : '') + '</b>';
      sum.innerHTML = s;
      /* what the buttons would do */
      var lines = [];
      if (st.q && !hs.length && (st.cs || st.ww)) lines.push('Try without Match case or Whole words.');
      if (hs.length) {
        var why = [];
        if (locked) why.push(locked + ' locked, not changed');
        if (fields && !st.fields) why.push(plural(fields, 'match', 'matches') + ' in a template field, left alone');
        var what = !rd ? '' : st.r ? 'Replace all changes ' + plural(ok.length, 'match', 'matches') + ' to “' + c.esc(st.r.length > 30 ? st.r.slice(0, 29) + '…' : st.r) + '”'
          : '<b>Replace with is empty:</b> Replace all deletes ' + plural(ok.length, 'match', 'matches');
        if (!rd) lines.push('Type the new text in Replace with.' + (why.length ? ' Replace all will leave ' + why.join('; ') + '.' : ''));
        else lines.push(what + (why.length ? ' (' + why.join('; ') + ')' : '') + '.');
      }
      if (res.chartN || res.qrN) {
        var also = [];
        if (res.chartN) also.push(plural(res.chartN, 'chart'));
        if (res.qrN) also.push(plural(res.qrN, 'QR code'));
        lines.push('<span class="sx-ft-aside">Also in ' + also.join(' and ') + '. Their words are data: edit them in the ' + (res.chartN && res.qrN ? 'chart or QR code' : res.chartN ? 'chart' : 'QR code') + '.</span>');
      }
      note.innerHTML = lines.map(function (l) { return '<p>' + l + '</p>'; }).join('');
      note.hidden = !lines.length;
      /* rows, grouped by page (focus stays on the row it was on) */
      if (st.cur >= hs.length) st.cur = -1;
      var fa = document.activeElement, keep = fa && list.contains(fa) ? { i: fa.getAttribute('data-i'), cls: fa.classList.contains('sx-ft-one') ? '.sx-ft-one' : '.sx-ft-hit' } : null;
      draw();
      if (keep) { var back = list.querySelector(keep.cls + '[data-i="' + keep.i + '"]') || list.querySelector('.sx-ft-hit'); if (back) back.focus({ preventScroll: true }); else find.input.focus(); }
      /* footer: same words as the note */
      var pb = foot.primary;
      pb.disabled = !st.q || !ok.length || !rd;
      pb.querySelector('span').textContent = 'Replace all' + (st.q && ok.length && rd ? ' (' + ok.length + ')' : '');
    }
    refresh();
    LIVE = { list: list, refresh: refresh };

    /* Arrow keys move between matches. */
    list.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var t = e.target.closest('.sx-ft-hit, .sx-ft-one');
      if (!t) return;
      var same = [].slice.call(list.querySelectorAll(t.classList.contains('sx-ft-hit') ? '.sx-ft-hit' : '.sx-ft-one'));
      var k = same.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1);
      if (k < 0 || k >= same.length) return;
      e.preventDefault();
      same[k].focus();
    });

    /* Focus: Ctrl+F / Ctrl+H ask for a field; after a replace the next match (or Find) keeps the keyboard place. */
    var want = o.ftFocus;
    delete o.ftFocus;
    if (want === 'replace') st.rTouched = true;
    var fa = st.focusAt;
    st.focusAt = -1;
    setTimeout(function () {
      if (!find.input.isConnected) return;
      if (want === 'replace' && st.q) { rep.focus(); rep.select(); }
      else if (want) { find.input.focus(); find.input.select(); }
      else if (fa === -2) find.input.focus();
      else if (st.cur >= 0 && Date.now() - st.hitAt < 2500 && (!document.activeElement || document.activeElement === document.body)) {
        var hb = list.querySelector('.sx-ft-hit[data-i="' + st.cur + '"]');   /* the panel redrew after a match on another page opened: keep the keyboard on it */
        if (hb) hb.focus({ preventScroll: false });
      }
      else if (fa >= 0) {
        var ones = list.querySelectorAll('.sx-ft-one');
        var t = ones[Math.min(fa, ones.length - 1)];
        if (t && !t.disabled) t.focus(); else find.input.focus();
      }
    }, 0);
  };
  P._textTab.focus = function (which) {
    var body = document.getElementById('sx-panel-body');
    if (which === 'replace') MEM.rTouched = true;
    var f = body && body.querySelector(which === 'replace' && MEM.q ? '.sx-ft-rep' : '.sx-ft-find input');
    if (f) { f.focus(); f.select && f.select(); }
    return !!f;
  };

  /* The list follows the design while the tab is open: an edit, an undo or a page change (the open page, This page only). */
  var liveT = 0;
  function follow() {
    stale();
    if (!LIVE) return;
    clearTimeout(liveT);
    liveT = setTimeout(function () { if (LIVE && LIVE.list.isConnected) LIVE.refresh(); else LIVE = null; }, 120);
  }
  hook('change', follow);
  hook('history', follow);
  hook('page', follow);

  /* Ctrl+F (find) and Ctrl+H (replace): the Text tab of Replace all, with the field ready to type in. */
  CMDS.findText = function (c, arg) {
    if (!c.S.project) { c.toast('Open or start a design first.'); return; }
    var which = arg === 'replace' ? 'replace' : 'find';
    if (c.S.panel === 'replace' && (c.S.panelOpts || {}).tab === 'text' && P._textTab.focus(which)) return;
    c.openPanel('replace', { tab: 'text', ftFocus: which });
  };

  /* For tests and the agent: what the tab would find with the current or given settings. */
  P._findText = { scan: function (c, st) { stale(); return scan(c, Object.assign({}, MEM, st || {})); }, state: MEM, snippet: snippet };
})();
