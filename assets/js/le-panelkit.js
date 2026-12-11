/* JustEdit panel kit (both studios): the panel primitives as a small API on LE.pk. The look is le-panelkit.css; the
   rules, class names and examples are in docs/PANEL-UX.md; the spec is docs/research/UI-REDESIGN-SPEC-2026-11.md §6.

   Loaded with the first paint (a plain tag before the panels), so any panel can call it while it draws. On its own it:
   - keeps the sticky region's scrolled state: .is-scrolled on the sticky region stuck at the top of a panel body (or on
     the panel header when there is none), and --pk-sticky-h for scroll-padding, so focus never lands under it;
   - gives every panel search field a clear button; Esc clears it, a second Esc leaves it; "/" focuses the open panel's
     search (desktop);
   - Alt+Left (and the header's Back chevron) leaves a drilled page;
   - fades chip rows (.pk-chips) at the edge that has more.

   API (every builder takes a host to append to, or null to only return the node):
     header(body, { title, back })            set the panel header's title and Back chevron (or build a .pk-head)
     sticky(host)                             the sticky region of a body or page (made if missing)
     search(host, { placeholder, label, onInput, onSubmit, value, help, debounce })
     seg(host, items, { value, onChange, label })        segmented tabs, 2 to 4
     chips(host, items, { value, onChange, multi, scroll, label })
     section(host, { title, more, moreLabel, desc })     returns the section's body
     tiles(host, items, { onPick })                      category tiles; an item with .page drills in
     grid(host, items, { cols, ratio, onPick, names, contain })
     drill(body, page) / back(body) / depth(body)        drill-in pages (push / pop are the same functions)
     stack(body) → { depth, path, ids, top, push, pop, popTo, reset }   the page stack, any depth; popTo(body, n), path(body)
       Esc or Backspace (focus in the panel, not typing), Alt+Left, the Back chevron or a swipe right on touch go back.
     shelf(host, { id, title, count, preview(box, max), page | expand(box) | more })   a row of 2-4 items and "See all ›"
     empty(host, { q, suggest, onSuggest, title, text, icon, action })
     footer(body, primary, secondary)                    the sticky action footer
     slider(host, { label, min, max, step, value, reset, center, unit, onInput, onChange, help })
     swatches(host, colors, { value, onPick, max, picker, label })
     row(host, { thumb, name, meta, selected, onClick, actions }) / list(host, rows, { onReorder })
     toast(msg, { action: { label, fn }, done, ms })
     popover(anchor, content, { title, menu, onClose }) / menu(items)
     sheet(content, { title, detent, onClose })
   Markup strings given as previews or icons are trusted module code, never user text (user text goes in as text). */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pk && LE.pk.version) return;
  var d = document;

  /* ---------------------------------------------------------------- helpers */
  function reduced() { try { return global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function coarse() { try { return global.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function el(tag, cls, attrs, text) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function put(host, node) { if (host && host.appendChild) host.appendChild(node); return node; }
  function nodeOf(x) {
    if (x == null) return null;
    if (x.nodeType) return x;
    if (typeof x === 'string') {
      if (/^\s*</.test(x)) { var t = d.createElement('template'); t.innerHTML = x.trim(); return t.content.firstElementChild; }
      var im = el('img', null, { src: x, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
      return im;
    }
    return null;
  }
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICONS = {
    back: '<path d="m15 18-6-6 6-6"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'
  };
  function icon(name) {
    if (name && name.nodeType) return name;
    if (typeof name === 'string' && /^\s*</.test(name)) return nodeOf(name);
    var t = d.createElement('template'); t.innerHTML = SVG + (ICONS[name] || ICONS.plus) + '</svg>'; return t.content.firstChild;
  }
  function debounce(fn, ms) { var t = 0; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  function help(node, id) { if (id) node.setAttribute('data-le-help', id); }
  function fire(node, type, detail) { try { node.dispatchEvent(new CustomEvent(type, { bubbles: true, detail: detail })); } catch (e) {} }
  function visible(n) { return !!(n && n.isConnected && n.getClientRects().length); }
  /* A body given as the studio ctx (c.E.panelBody), a panel or a body. */
  function bodyOf(x) {
    if (!x) return d.getElementById('sx-panel-body') || d.getElementById('ps-panel-body');
    if (x.nodeType) return x.matches('.sx-panel, .ps-panel, .pk-sheet') ? x.querySelector('.sx-panel-body, .ps-panel-body, .pk-body') : (x.closest('.sx-panel-body, .ps-panel-body, .pk-body') || x);
    if (x.E && x.E.panelBody) return x.E.panelBody;
    if (x.panelBody) return x.panelBody;
    return null;
  }
  function panelOf(body) { return body && (body.closest('.sx-panel, .ps-panel, .pk-sheet, .pk-panel') || body.parentElement); }
  function headOf(body) { var p = panelOf(body); return p ? p.querySelector(':scope > .sx-panel-head, :scope > .ps-panel-head, :scope > .pk-head, .sx-panel-head, .ps-panel-head') : null; }
  function titleOf(head) {
    if (!head) return null;
    return head.querySelector('.sx-panel-title h2, .pk-title') || head.querySelector('.ps-panel-title > span:last-child') || head.querySelector('h2');
  }

  /* ---------------------------------------------------------------- scrolled state */
  var STICKIES = ':scope > .sx-sticky, :scope > .pk-sticky, :scope > .pk-page.is-top > .sx-sticky, :scope > .pk-page.is-top > .pk-sticky, :scope > .sxe-tabs, :scope > .ps-pane:not([hidden]) > .ps-gfx-head';
  var bound = [];
  function update(body) {
    if (!body || !body.isConnected) return;
    /* A closed panel has nothing to measure (and measuring it forced a layout at every boot). Opening it resizes the body,
       and the ResizeObserver below runs this again. */
    var st = body.__pk;
    /* A re-render emptied the body: the drill state goes with it. */
    if (st && st.stack.length && !body.querySelector(':scope > .pk-page')) resetDrill(body);
    if (body.closest('[hidden]')) return;
    var scrolled = body.scrollTop > 0;
    var br = body.getBoundingClientRect();
    var top = br.top + body.clientTop;
    var list = [].slice.call(body.querySelectorAll(STICKIES)).filter(visible);
    var stuck = null;
    list.forEach(function (s) {
      var on = scrolled && !stuck && s.getBoundingClientRect().top <= top + 1;
      if (on) stuck = s;
      s.classList.toggle('is-scrolled', on);
    });
    var head = headOf(body);
    if (head) head.classList.toggle('is-scrolled', scrolled && !stuck && !list.length);
    var h = list.length ? Math.round(list[0].getBoundingClientRect().height) : 0;
    if (body.__pkH !== h) { body.__pkH = h; body.style.setProperty('--pk-sticky-h', h + 'px'); }
  }
  function bind(body) {
    if (!body || body.__pkBound) return body;
    body.__pkBound = true;
    bound.push(body);
    var raf = 0;
    var go = function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; update(body); }); };
    body.addEventListener('scroll', go, { passive: true });
    if (global.MutationObserver) new MutationObserver(go).observe(body, { childList: true });
    if (global.ResizeObserver) try { new ResizeObserver(go).observe(body); } catch (e) {}
    go();
    return body;
  }
  function bindAll() { ['sx-panel-body', 'ps-panel-body'].forEach(function (id) { var b = d.getElementById(id); if (b) bind(b); }); }

  /* ---------------------------------------------------------------- header */
  function header(x, o) {
    o = o || {};
    var body = bodyOf(x);
    var head = headOf(body);
    if (!head) {
      head = el('div', 'pk-head');
      head.appendChild(el('h2', 'pk-title', null, o.title || ''));
      if (o.onClose) { var cx = el('button', 'pk-iconbtn has-label', { type: 'button', 'aria-label': 'Close', title: 'Close' }); cx.appendChild(icon('x')); cx.appendChild(el('span', null, null, 'Close')); cx.onclick = o.onClose; head.appendChild(cx); }
      if (body && body.parentNode) body.parentNode.insertBefore(head, body);
    }
    var t = titleOf(head);
    if (t && o.title != null) t.textContent = o.title;
    var b = head.querySelector(':scope > .pk-back');
    if (o.back && !b) {
      b = el('button', (head.classList.contains('pk-head') ? 'pk-iconbtn' : head.classList.contains('ps-panel-head') ? 'ps-ib' : 'sx-iconbtn') + ' pk-back has-label', { type: 'button', 'aria-label': o.backLabel || 'Back', title: o.backLabel || 'Back' });
      b.appendChild(icon('back'));
      b.appendChild(el('span', null, null, 'Back'));
      head.insertBefore(b, head.firstChild);
    }
    if (b) {
      if (!o.back) b.remove();
      else { b.onclick = typeof o.back === 'function' ? o.back : function () { back(body); }; if (o.backLabel) { b.setAttribute('aria-label', o.backLabel); b.title = o.backLabel; } }
    }
    return head;
  }

  /* ---------------------------------------------------------------- sticky */
  function sticky(host) {
    var s = host.querySelector(':scope > .sx-sticky, :scope > .pk-sticky');
    if (!s) { s = el('div', 'sx-sticky pk-sticky'); host.insertBefore(s, host.firstChild); }
    else s.classList.add('pk-sticky');
    var b = bodyOf(host);
    if (b) { bind(b); update(b); }
    return s;
  }

  /* ---------------------------------------------------------------- search */
  function search(host, o) {
    o = o || {};
    var wrap = el('div', 'sx-search pk-search', { role: 'search' });
    help(wrap, o.help);
    var ic = icon('search'); ic.setAttribute('class', 'pk-search-ic'); wrap.appendChild(ic);
    var input = el('input', null, { type: 'search', placeholder: o.placeholder || 'Search', 'aria-label': o.label || o.placeholder || 'Search', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
    if (o.value) input.value = o.value;
    wrap.appendChild(input);
    clearBtn(wrap);
    var run = debounce(function () { if (o.onInput) o.onInput(input.value.trim()); }, o.debounce == null ? 120 : o.debounce);
    input.addEventListener('input', function () { wrap.classList.toggle('has-value', !!input.value); run(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && o.onSubmit) o.onSubmit(input.value.trim()); });
    wrap.classList.toggle('has-value', !!input.value);
    put(host, wrap);
    return { el: wrap, input: input, value: function () { return input.value.trim(); }, set: function (v) { input.value = v || ''; wrap.classList.toggle('has-value', !!input.value); run(); }, focus: function () { input.focus(); } };
  }
  function clearBtn(wrap) {
    var x = wrap.querySelector(':scope > .pk-search-x');
    if (x) return x;
    x = el('button', 'pk-search-x', { type: 'button', 'aria-label': 'Clear search', tabindex: '-1' });
    x.appendChild(icon('x'));
    x.addEventListener('click', function () {
      var input = wrap.querySelector('input');
      if (!input) return;
      input.value = '';
      wrap.classList.remove('has-value');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    });
    wrap.appendChild(x);
    return x;
  }
  /* Every panel search field (built here or by a module): a clear button while it has text; Esc clears, Esc again leaves. */
  var SEARCH_WRAP = '.sx-search, .pk-search';
  function onSearchInput(e) {
    var t = e.target;
    if (!t || t.tagName !== 'INPUT') return;
    var wrap = t.parentElement;
    if (!wrap || !wrap.matches(SEARCH_WRAP)) return;
    clearBtn(wrap);
    wrap.classList.toggle('has-value', !!t.value);
  }
  function onKey(e) {
    var t = e.target;
    /* Esc in a search field: clear it, then leave it. */
    if (e.key === 'Escape' && t && t.tagName === 'INPUT' && t.parentElement && t.parentElement.matches(SEARCH_WRAP)) {
      if (t.value) { e.preventDefault(); e.stopPropagation(); t.value = ''; t.parentElement.classList.remove('has-value'); t.dispatchEvent(new Event('input', { bubbles: true })); }
      else {
        e.stopPropagation();
        /* An empty search on a drilled page: Esc goes back a page (its own search is part of that page). */
        var db = t.closest('.pk-page.is-top') ? drilledBody(t) : null;
        if (db) { e.preventDefault(); back(db); } else t.blur();
      }
      return;
    }
    var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    /* Alt+Left: back from a drilled page. */
    if (e.altKey && e.key === 'ArrowLeft' && !typing) {
      var b = drilledBody(t);
      if (b) { e.preventDefault(); e.stopPropagation(); back(b); }
      return;
    }
    /* "/" focuses the open panel's search (desktop; the site-wide search keeps "/" when no panel has one). */
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !coarse()) {
      var f = panelSearch();
      if (f) { e.preventDefault(); e.stopPropagation(); f.focus(); f.select && f.select(); }
    }
  }
  /* Esc or Backspace with focus in a drilled panel (not in a field, no menu or dialog open): back one page. Listened to on
     the document as the event bubbles, so a control inside the page that uses the key itself (and stops it or prevents its
     default) keeps it; the studio's own Esc (close the panel) never sees it. */
  function onBackKey(e) {
    if (e.key !== 'Escape' && e.key !== 'Backspace') return;
    var t = e.target;
    var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (typing || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || pop || overlayOpen(t)) return;
    var inPanel = t && t.closest && t.closest('.sx-panel, .ps-panel, .pk-sheet');
    var bb = inPanel ? drilledBody(t) : null;
    if (bb && panelOf(bb) && panelOf(bb).contains(t)) { e.preventDefault(); e.stopPropagation(); back(bb); }
  }
  function overlayOpen(t) {
    var m = d.getElementById('sx-modal'), p = d.getElementById('sx-pop');
    if ((m && !m.hidden) || (p && !p.hidden)) return true;
    return [].some.call(d.querySelectorAll('[role="dialog"][aria-modal="true"], .pk-pop'), function (n) { return visible(n) && !(t && n.contains(t)); });
  }
  function panelSearch() {
    var bodies = [d.getElementById('sx-panel-body'), d.getElementById('ps-panel-body')].concat([].slice.call(d.querySelectorAll('.pk-sheet .pk-body')));
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!visible(b)) continue;
      var f = [].filter.call(b.querySelectorAll('input[type="search"]'), visible)[0];
      if (f) return f;
    }
    return null;
  }

  /* ---------------------------------------------------------------- segmented tabs */
  function seg(host, items, o) {
    o = o || {};
    var root = el('div', 'pk-seg has-thumb is-still', { role: 'tablist', 'aria-label': o.label || null });
    var thumb = el('span', 'pk-seg-thumb', { 'aria-hidden': 'true' });
    root.appendChild(thumb);
    root.style.setProperty('--n', items.length);
    var value = o.value != null ? o.value : (items[0] && items[0].id);
    var btns = items.map(function (it) {
      var b = el('button', null, { type: 'button', role: 'tab', 'data-id': it.id, 'aria-controls': it.controls || null, disabled: it.disabled || null });
      help(b, it.help);
      if (it.icon) b.appendChild(icon(it.icon));
      b.appendChild(el('span', null, null, it.label));
      b.addEventListener('click', function () { set(it.id); });
      root.appendChild(b);
      return b;
    });
    function set(id, silent) {
      var i = items.findIndex(function (it) { return it.id === id; });
      if (i < 0) return;
      var changed = id !== value;
      value = id;
      btns.forEach(function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); b.tabIndex = k === i ? 0 : -1; });
      root.style.setProperty('--i', i);
      items.forEach(function (it) { if (it.panel) it.panel.hidden = it.id !== id; });
      if (changed && !silent && o.onChange) o.onChange(id);
    }
    root.addEventListener('keydown', function (e) {
      var i = btns.indexOf(d.activeElement);
      if (i < 0) return;
      var n = btns.length, j = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % n;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + n) % n;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = n - 1;
      if (j < 0) return;
      e.preventDefault();
      for (var k = 0; k < n && btns[j].disabled; k++) j = (j + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? n - 1 : 1)) % n;
      btns[j].focus();
      set(items[j].id);
    });
    set(value, true);
    put(host, root);
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('is-still'); }); });
    return { el: root, value: function () { return value; }, set: set };
  }

  /* ---------------------------------------------------------------- chips */
  function chips(host, items, o) {
    o = o || {};
    var row = el('div', 'pk-chips' + (o.scroll === false ? '' : ' is-scroll'), { role: 'group', 'aria-label': o.label || null });
    var value = o.multi ? (o.value || []).slice() : o.value;
    var btns = items.map(function (it) {
      var b = el('button', 'pk-chip', { type: 'button', 'data-id': it.id });
      help(b, it.help);
      b.appendChild(d.createTextNode(it.label));
      if (it.count != null) b.appendChild(el('small', null, null, String(it.count)));
      b.addEventListener('click', function () {
        if (o.multi) { var k = value.indexOf(it.id); if (k < 0) value.push(it.id); else value.splice(k, 1); }
        else value = value === it.id && o.toggle ? null : it.id;
        sync();
        if (o.onChange) o.onChange(o.multi ? value.slice() : value);
      });
      row.appendChild(b);
      return b;
    });
    function sync() { btns.forEach(function (b, i) { var id = items[i].id; b.setAttribute('aria-pressed', String(o.multi ? value.indexOf(id) >= 0 : value === id)); }); }
    sync();
    put(host, row);
    fades(row);
    return { el: row, value: function () { return o.multi ? value.slice() : value; }, set: function (v) { value = o.multi ? (v || []).slice() : v; sync(); } };
  }
  function fade(n) {
    var more = n.scrollWidth > n.clientWidth + 2;
    n.classList.toggle('sx-fade-r', more && n.scrollLeft + n.clientWidth < n.scrollWidth - 2);
    n.classList.toggle('sx-fade-l', more && n.scrollLeft > 2);
  }
  /* Measured again once the panel has finished opening: a row built while its panel slides in has no width yet. */
  function fades(n) { requestAnimationFrame(function () { fade(n); }); setTimeout(function () { if (n.isConnected) fade(n); }, 400); if (global.ResizeObserver && !n.__pkRO) { n.__pkRO = true; try { new ResizeObserver(function () { fade(n); }).observe(n); } catch (e) {} } }

  /* ---------------------------------------------------------------- sections */
  function section(host, o) {
    o = o || {};
    var sec = el('section', 'pk-sec', { 'aria-label': o.title || null });
    var h = el('div', 'pk-sec-h');
    h.appendChild(el('h3', null, null, o.title || ''));
    help(h.firstChild, o.help);
    if (o.more) {
      var m = el('button', 'pk-more', { type: 'button' }, o.moreLabel || (o.count != null ? 'All ' + Number(o.count).toLocaleString() : 'See all'));
      m.addEventListener('click', function (e) { if (typeof o.more === 'function') o.more(e); else if (o.more.page) drill(host, o.more.page); });
      h.appendChild(m);
    }
    sec.appendChild(h);
    if (o.desc) sec.appendChild(el('p', 'pk-sec-d', null, o.desc));
    var body = el('div', 'pk-sec-b');
    sec.appendChild(body);
    put(host, sec);
    sec.body = body;
    return body;
  }

  /* ---------------------------------------------------------------- shelves */
  /* shelf(host, { id, title, count, desc, preview(box, max), page | expand(box) | more(e), moreLabel }): a category row that
     always shows a few real items (preview draws 2 to 4 of them into box, once the row first scrolls into view; it may
     return a Promise) and "See all ›". With page, See all pushes that page (LE.pk.drill); with expand (a small set) the
     rest opens in place and the button becomes "Show less". */
  function shelf(host, o) {
    o = o || {};
    var sec = el('section', 'pk-shelf', { 'aria-label': o.title || null, 'data-pk-shelf': o.id || null });
    var h = el('div', 'pk-shelf-h');
    var tt = el('h3', 'pk-shelf-t', null, o.title || '');
    help(tt, o.help);
    h.appendChild(tt);
    if (o.count != null) h.appendChild(el('span', 'pk-shelf-n', { 'aria-hidden': 'true' }, typeof o.count === 'number' ? o.count.toLocaleString() : String(o.count)));
    var more = null;
    if (o.page || o.expand || o.more) {
      more = el('button', 'pk-more pk-shelf-more', { type: 'button', 'aria-label': (o.moreLabel || 'See all') + ' ' + (o.title || ''), 'aria-expanded': o.expand ? 'false' : null });
      more.appendChild(el('span', null, null, o.moreLabel || 'See all'));
      var ch = icon('chev'); ch.setAttribute('class', 'pk-shelf-chev'); more.appendChild(ch);
      h.appendChild(more);
    }
    sec.appendChild(h);
    if (o.desc) sec.appendChild(el('p', 'pk-shelf-d', null, o.desc));
    var box = el('div', 'pk-shelf-b');
    sec.appendChild(box);
    var full = null;
    function maxN() { var w = (host && host.getBoundingClientRect ? host.getBoundingClientRect().width : 0) || 320; return w < 380 ? 3 : 4; }
    if (typeof o.preview === 'function') {
      for (var k = 0; k < 3; k++) box.appendChild(el('span', 'skel pk-shelf-skel'));
      /* (watched once it is in the page: a row built in a detached node and swapped in would never report itself) */
      whenIn(sec, function () { lazy(sec, run); });
    }
    function run() {
      Promise.resolve().then(function () { box.textContent = ''; return o.preview(box, maxN()); }).then(function () {
        if (!box.children.length) sec.classList.add('is-empty');
      }, function () { box.textContent = ''; sec.classList.add('is-empty'); });
    }
    function open(e) {
      if (o.expand) {
        var on = more.getAttribute('aria-expanded') !== 'true';
        if (!full) { full = el('div', 'pk-shelf-all'); sec.appendChild(full); try { o.expand(full); } catch (err) { if (global.console) console.error(err); } }
        full.hidden = !on;
        box.hidden = on && !o.keepPreview;
        more.setAttribute('aria-expanded', String(on));
        more.firstChild.textContent = on ? 'Show less' : (o.moreLabel || 'See all');
        sec.classList.toggle('is-open', on);
        return;
      }
      if (typeof o.more === 'function') { o.more(e); return; }
      if (o.page) drill(host, Object.assign({ id: o.id, title: o.title }, o.page));
    }
    if (more) more.addEventListener('click', open);
    put(host, sec);
    sec.body = box;
    return { el: sec, body: box, more: more, open: open };
  }

  /* ---------------------------------------------------------------- tiles */
  /* Category tiles: three real previews (Nodes, image URLs, trusted SVG markup, or a function returning them, maybe a
     Promise, called when the tile first scrolls into view), a label and a count. */
  var io = null, watched = [], sweepT = 0;
  function lazy(node, fn) {
    if (!global.IntersectionObserver) { fn(); return; }
    if (!io) io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); var f = en.target.__pkLazy; en.target.__pkLazy = null; if (f) f(); } }); }, { rootMargin: '120px' });
    node.__pkLazy = fn;
    io.observe(node);
    watched.push(node);
    /* Tiles of a panel that was drawn again or closed are no longer watched (the observer kept them, and their panel, alive). */
    if (!sweepT) sweepT = setTimeout(function () {
      sweepT = 0;
      watched = watched.filter(function (n) { if (n.isConnected && n.__pkLazy) return true; if (n.__pkLazy) { io.unobserve(n); n.__pkLazy = null; } return false; });
    }, 1000);
  }
  /* fn once node is in the document (checked each frame for up to ~2 s). */
  function whenIn(node, fn) {
    var n = 0;
    (function check() { if (node.isConnected) { fn(); return; } if (++n < 120) requestAnimationFrame(check); })();
  }
  function fillPreviews(pv, list) {
    var arr = [].concat(list || []).filter(Boolean).slice(0, 3);
    pv.textContent = '';
    arr.forEach(function (x) { var n = nodeOf(x); if (n) pv.appendChild(n); });
    pv.classList.toggle('is-one', arr.length === 1);
  }
  function tiles(host, items, o) {
    o = o || {};
    var grid = el('div', 'pk-tiles', { role: 'list' });
    items.forEach(function (it) {
      var t = el('button', 'pk-tile' + (it.feature ? ' is-feature' : ''), { type: 'button', role: 'listitem', 'data-id': it.id, 'aria-pressed': it.selected != null ? String(!!it.selected) : null });
      help(t, it.help);
      var pv = el('span', 'pk-tile-pv', { 'aria-hidden': 'true' });
      var l = el('span', 'pk-tile-l');
      l.appendChild(el('span', null, null, it.label));
      if (it.count != null) l.appendChild(el('span', 'pk-tile-n', null, typeof it.count === 'number' ? it.count.toLocaleString() : String(it.count)));
      t.appendChild(pv); t.appendChild(l);
      if (typeof it.previews === 'function') {
        for (var k = 0; k < 3; k++) pv.appendChild(el('span', 'skel'));
        lazy(t, function () { Promise.resolve().then(function () { return it.previews(); }).then(function (r) { fillPreviews(pv, r); }, function () { pv.textContent = ''; }); });
      } else fillPreviews(pv, it.previews);
      t.addEventListener('click', function (e) {
        if (it.onClick) it.onClick(it, e);
        else if (o.onPick) o.onPick(it, e);
        if (it.page && !e.defaultPrevented) drill(host, Object.assign({ title: it.label }, it.page));
      });
      grid.appendChild(t);
    });
    return put(host, grid);
  }

  /* ---------------------------------------------------------------- asset grid */
  function grid(host, items, o) {
    o = o || {};
    var g = el('div', 'pk-grid', { role: 'list' });
    if (o.cols) g.style.setProperty('--cols', o.cols);
    if (o.ratio) g.style.setProperty('--r', o.ratio);
    items.forEach(function (it) {
      var c = el('button', 'pk-cell' + (it.port ? ' is-port' : '') + (o.contain ? ' is-contain' : ''), { type: 'button', role: 'listitem', 'data-id': it.id, 'aria-label': it.label || null });
      help(c, it.help);
      var art = el('span', 'pk-cell-art', { 'aria-hidden': 'true' });
      var sk = el('span', 'skel');
      art.appendChild(sk);
      var n = nodeOf(it.node || it.src);
      if (n) {
        if (n.tagName === 'IMG' && !n.complete) { n.addEventListener('load', function () { sk.remove(); }); n.addEventListener('error', function () { sk.remove(); }); }
        else sk.remove();
        art.appendChild(n);
      }
      c.appendChild(art);
      if (o.names && it.label) c.appendChild(el('span', 'pk-cell-name', null, it.label));
      c.addEventListener('click', function (e) { if (it.onClick) it.onClick(it, e); else if (o.onPick) o.onPick(it, e); });
      g.appendChild(c);
    });
    return put(host, g);
  }

  /* ---------------------------------------------------------------- drill-in */
  /* drill(body, { title, render(page, api), search: { placeholder, onInput }, onBack }) pushes a page over the panel's
     content. The parent stays in the DOM (hidden) with its scroll position, so Back returns exactly where it was. */
  function stateOf(body) { if (!body.__pk) body.__pk = { stack: [] }; return body.__pk; }
  function live(body, text) {
    var p = panelOf(body) || body;
    var n = p.querySelector(':scope .pk-live');
    if (!n) { n = el('div', 'pk-live', { 'aria-live': 'polite', role: 'status' }); body.appendChild(n); }
    n.textContent = '';
    setTimeout(function () { n.textContent = text; }, 60);
  }
  /* page.instant: no slide, no focus move, no announcement (a panel drawn again puts its pages back this way). */
  function drill(x, page) {
    var body = bodyOf(x);
    if (!body || !page) return null;
    bind(body);
    swipe(body);
    var st = stateOf(body);
    /* The panel was drawn again since the last push: its old pages are gone, so is their stack. */
    if (st.stack.length && !body.querySelector(':scope > .pk-page')) resetDrill(body);
    var head = headOf(body);
    var t = titleOf(head);
    if (!st.stack.length) st.rootTitle = t ? t.textContent : '';
    var prevTop = body.querySelector(':scope > .pk-page.is-top');
    st.stack.push({ scroll: page.instant && page.scroll != null ? page.scroll : body.scrollTop, opener: page.instant ? null : d.activeElement, title: t ? t.textContent : '', page: prevTop, id: prevTop && prevTop.__pkPage ? prevTop.__pkPage.id : null });
    if (prevTop) prevTop.classList.remove('is-top');
    var pg = el('section', 'pk-page is-top', { 'aria-label': page.title || null, 'data-pk-page': page.id || null, 'data-pk-depth': String(st.stack.length) });
    var api = { page: pg, body: body, depth: st.stack.length,
      back: function () { return back(body); },
      push: function (sub) { return drill(body, sub); },
      sticky: function () { return sticky(pg); },
      title: function (v) { if (v == null) return page.title; page.title = v; pg.setAttribute('aria-label', v); if (pg.classList.contains('is-top')) header(body, { title: v }); } };
    if (page.search) {
      var s = sticky(pg);
      api.search = search(s, page.search);
    }
    body.classList.add('pk-drilled');
    body.classList.remove('pk-back-in');
    body.appendChild(pg);
    pg.__pkPage = page;
    pg.__pkApi = api;
    try { if (page.render) page.render(pg, api); } catch (err) { if (global.console) console.error(err); empty(pg, { title: 'This did not open', text: 'Go back and try again. Your design is safe.' }); }
    body.scrollTop = page.instant && page.top ? page.top : 0;
    if (!page.instant) pg.classList.add('is-in');   /* slides in 24 px (a cross-fade under reduced motion: le-panelkit.css) */
    header(body, { title: page.title || (t && t.textContent) || '', back: function () { back(body); }, backLabel: 'Back to ' + (st.stack[st.stack.length - 1].title || 'the list') });
    var hb = head && head.querySelector('.pk-back');
    if (hb && !page.instant) try { hb.focus({ preventScroll: true }); } catch (e) {}
    if (!page.instant) live(body, (page.title || '') + (st.stack.length > 1 ? ', in ' + (st.stack[st.stack.length - 1].title || '') : ''));
    update(body);
    fire(body, 'pk-drill', { title: page.title, id: page.id, depth: st.stack.length, instant: !!page.instant });
    return api;
  }
  /* back(body, { instant }) pops one page; the page below gets its scroll position and focus (its opener) back. */
  function back(x, o) {
    var body = bodyOf(x);
    if (!body || !body.__pk || !body.__pk.stack.length) return false;
    o = o || {};
    var st = body.__pk;
    var cur = body.querySelector(':scope > .pk-page.is-top');
    var prev = st.stack.pop();
    if (cur) { if (cur.__pkPage && cur.__pkPage.onBack) try { cur.__pkPage.onBack(); } catch (e) {} cur.remove(); }
    if (prev.page && prev.page.isConnected) { prev.page.classList.add('is-top'); prev.page.classList.remove('is-in'); if (!o.instant) { void prev.page.offsetWidth; prev.page.classList.add('is-in'); } }
    else { body.classList.remove('pk-drilled'); body.classList.remove('pk-back-in'); if (!o.instant) { void body.offsetWidth; body.classList.add('pk-back-in'); setTimeout(function () { body.classList.remove('pk-back-in'); }, 400); } }
    body.scrollTop = prev.scroll;
    /* Content that arrives late (pictures) can make the page taller after this: try again for a moment. */
    var depth = st.stack.length;
    var want = prev.scroll, tries = 0;
    if (want > 0) setTimeout(function again() { if (!body.isConnected || st.stack.length !== depth) return; if (Math.abs(body.scrollTop - want) > 2 && ++tries < 10) { body.scrollTop = want; setTimeout(again, 60); } }, 30);
    header(body, { title: prev.title, back: depth ? function () { back(body); } : false, backLabel: depth ? 'Back to ' + (st.stack[depth - 1].title || 'the list') : null });
    if (!o.instant && prev.opener && prev.opener.isConnected && visible(prev.opener)) try { prev.opener.focus({ preventScroll: true }); } catch (e) {}
    else if (!o.instant) { var hb = headOf(body) && headOf(body).querySelector('.pk-back'); var tgt = depth ? (hb || prev.page) : null; if (tgt) try { tgt.focus({ preventScroll: true }); } catch (e) {} }
    if (!o.instant) live(body, prev.title || '');
    update(body);
    fire(body, 'pk-back', { depth: depth, id: prev.id, instant: !!o.instant });
    return true;
  }
  /* popTo(body, n): back to depth n (0 = the panel's own content), the pages between without animation. */
  function popTo(x, n) {
    var body = bodyOf(x);
    n = Math.max(0, n | 0);
    var k = 0;
    while (depth(body) > n) { var last = depth(body) === n + 1; if (!back(body, { instant: !last })) break; k++; }
    return k;
  }
  /* The titles from the panel's own title to the page on top: ['Elements', 'Illustrations', 'Open Peeps']. */
  function path(x) {
    var body = bodyOf(x);
    if (!body || !body.__pk || !body.__pk.stack.length) { var t = titleOf(headOf(body)); return t ? [t.textContent] : []; }
    var st = body.__pk, out = st.stack.map(function (s) { return s.title; });
    var top = body.querySelector(':scope > .pk-page.is-top');
    out.push(top && top.__pkPage ? top.__pkPage.title || '' : '');
    return out;
  }
  /* One object for a panel's page stack: what the Icons, Photos and Edit panels use (docs/PANEL-UX.md "Page stack"). */
  function stack(x) {
    var body = bodyOf(x);
    return {
      body: body,
      depth: function () { return depth(body); },
      path: function () { return path(body); },
      ids: function () { return [].map.call(body ? body.querySelectorAll(':scope > .pk-page') : [], function (p) { return p.__pkPage ? p.__pkPage.id || null : null; }); },
      top: function () { var p = body && body.querySelector(':scope > .pk-page.is-top'); return p ? p.__pkApi || null : null; },
      push: function (page) { return drill(body, page); },
      pop: function () { return back(body); },
      popTo: function (n) { return popTo(body, n); },
      reset: function () { return popTo(body, 0); }
    };
  }
  /* Swipe back on touch screens: a sideways drag to the right on a drilled page (not on a row that scrolls sideways, a
     slider or a field) follows the finger and, past 72 px or a flick, goes back. */
  function hScroller(n, stop) {
    for (; n && n !== stop && n.nodeType === 1; n = n.parentElement) {
      if (n.matches('input, textarea, select, [contenteditable], [role="slider"], .pk-slider, .pk-sheet-grip, [data-pk-noswipe]')) return true;
      if (n.scrollWidth > n.clientWidth + 2) { var ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
    }
    return false;
  }
  function swipe(body) {
    if (body.__pkSwipe || !('ontouchstart' in global)) return;
    body.__pkSwipe = true;
    var g = null;
    body.addEventListener('touchstart', function (e) {
      g = null;
      if (!depth(body) || e.touches.length !== 1 || hScroller(e.target, body)) return;
      var tc = e.touches[0];
      g = { x: tc.clientX, y: tc.clientY, t: Date.now(), on: false, pg: body.querySelector(':scope > .pk-page.is-top') };
    }, { passive: true });
    body.addEventListener('touchmove', function (e) {
      if (!g || !g.pg) return;
      var tc = e.touches[0], dx = tc.clientX - g.x, dy = tc.clientY - g.y;
      if (!g.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }
        if (dx > 12 && dx > Math.abs(dy) * 1.6) { g.on = true; g.pg.classList.add('is-swiping'); }
        else return;
      }
      g.dx = Math.max(0, dx);
      if (!reduced()) g.pg.style.transform = 'translateX(' + g.dx + 'px)';
      g.pg.style.opacity = String(Math.max(0.4, 1 - g.dx / 400));
    }, { passive: true });
    function end() {
      if (!g || !g.on) { g = null; return; }
      var v = (g.dx || 0) / Math.max(1, Date.now() - g.t), pg = g.pg, go = (g.dx || 0) > 72 || (v > 0.5 && g.dx > 24);
      pg.classList.remove('is-swiping');
      pg.style.transform = ''; pg.style.opacity = '';
      g = null;
      if (go) back(body);
    }
    body.addEventListener('touchend', end, { passive: true });
    body.addEventListener('touchcancel', function () { if (g && g.pg) { g.pg.classList.remove('is-swiping'); g.pg.style.transform = ''; g.pg.style.opacity = ''; } g = null; }, { passive: true });
  }
  function resetDrill(body) {
    var st = body.__pk;
    if (!st) return;
    st.stack = [];
    body.classList.remove('pk-drilled', 'pk-back-in');
    var head = headOf(body);
    var b = head && head.querySelector(':scope > .pk-back');
    if (b) b.remove();
  }
  function depth(x) {
    var b = bodyOf(x);
    if (!b || !b.__pk || !b.__pk.stack.length) return 0;
    /* drawn again since: its pages, and so its stack, are gone */
    if (!b.querySelector(':scope > .pk-page')) { resetDrill(b); return 0; }
    return b.__pk.stack.length;
  }
  function drilledBody(from) {
    if (from && from.closest && from.closest('[data-pk-own-keys]')) return null;   /* a widget with its own Alt+arrows (the page strip) */
    var b = from && from.closest && from.closest('.sx-panel-body, .ps-panel-body, .pk-body');
    if (!b) { var p = from && from.closest && from.closest('.sx-panel, .ps-panel, .pk-sheet'); b = p && p.querySelector('.sx-panel-body, .ps-panel-body, .pk-body'); }
    if (!b) b = [].filter.call(d.querySelectorAll('.pk-drilled'), visible)[0];
    return b && depth(b) ? b : null;
  }

  /* ---------------------------------------------------------------- empty state */
  function empty(host, o) {
    o = o || {};
    var box = el('div', 'pk-empty', { role: o.q != null ? 'status' : null });
    var art = el('span', 'pk-empty-art', { 'aria-hidden': 'true' });
    art.appendChild(icon(o.icon || (o.q != null ? 'search' : 'plus')));
    box.appendChild(art);
    box.appendChild(el('strong', null, null, o.title || (o.q != null ? 'No “' + o.q + '” yet' : 'Nothing here yet')));
    var sug = (o.suggest || []).slice(0, 3);
    if (o.text || sug.length) {
      var p = el('p');
      if (o.text) p.appendChild(d.createTextNode(o.text + (sug.length ? ' ' : '')));
      if (sug.length) {
        p.appendChild(d.createTextNode('Try '));
        sug.forEach(function (w, i) {
          var a = el('button', 'pk-link', { type: 'button' }, w);
          a.addEventListener('click', function () { if (o.onSuggest) o.onSuggest(w); });
          p.appendChild(a);
          p.appendChild(d.createTextNode(i === sug.length - 1 ? '.' : i === sug.length - 2 ? ' or ' : ', '));
        });
      }
      box.appendChild(p);
    }
    if (o.action) {
      var acts = el('div', 'pk-empty-acts');
      var b = el('button', 'btn btn-secondary btn-sm', { type: 'button' }, o.action.label);
      b.addEventListener('click', o.action.onClick || o.action.fn);
      acts.appendChild(b);
      box.appendChild(acts);
    }
    return put(host, box);
  }

  /* ---------------------------------------------------------------- footer */
  function button(spec, primary) {
    if (!spec) return null;
    if (spec.nodeType) return spec;
    var b = el('button', 'btn ' + (primary ? 'btn-primary is-primary' : 'btn-secondary'), { type: 'button', disabled: spec.disabled || null });
    help(b, spec.help);
    if (spec.icon) b.appendChild(icon(spec.icon));
    b.appendChild(el('span', null, null, spec.label));
    if (spec.onClick) b.addEventListener('click', spec.onClick);
    return b;
  }
  function footer(x, primary, secondary, o) {
    var body = bodyOf(x) || x;
    o = o || {};
    var f = el('div', 'pk-footer');
    var p = button(primary, true), s = button(secondary, false);
    if (p) f.appendChild(p);
    if (s) f.appendChild(s);
    body.appendChild(f);
    /* It stays the body's last child, so it sticks to the bottom however the panel grows. */
    if (global.MutationObserver) {
      var mo = new MutationObserver(function () { if (!f.isConnected) { mo.disconnect(); return; } if (f.parentNode.lastElementChild !== f && !f.parentNode.lastElementChild.classList.contains('pk-live')) f.parentNode.appendChild(f); });
      mo.observe(body, { childList: true });
    }
    return { el: f, primary: p, secondary: s };
  }

  /* ---------------------------------------------------------------- slider */
  var sid = 0;
  function slider(host, o) {
    o = o || {};
    var min = o.min == null ? 0 : +o.min, max = o.max == null ? 100 : +o.max, step = o.step == null ? 1 : +o.step;
    var def = o.reset != null ? +o.reset : o.center ? (o.center === true ? 0 : +o.center) : (o.value != null ? +o.value : min);
    var zero = o.center ? (o.center === true ? 0 : +o.center) : min;
    var id = 'pk-sl-' + (++sid);
    var row = el('div', 'pk-slider' + (o.center ? ' is-center' : ''));
    help(row, o.help);
    var lab = el('label', null, { for: id }, o.label || '');
    var val = el('input', 'pk-slider-v', { type: 'text', inputmode: 'decimal', 'aria-label': (o.label || 'Value') + ' value', spellcheck: 'false' });
    var rng = el('input', null, { type: 'range', id: id, min: min, max: max, step: step });
    row.appendChild(lab); row.appendChild(val); row.appendChild(rng);
    var dec = (String(step).split('.')[1] || '').length;
    function fmt(v) { var s = (+v).toFixed(dec); if (o.center && +v > 0) s = '+' + s; return s + (o.unit || ''); }
    function clamp(v) { v = Math.round((+v - min) / step) * step + min; return Math.min(max, Math.max(min, +v.toFixed(6))); }
    function paint() {
      var v = +rng.value;
      var RF = window.LE && window.LE.rangeFill;   /* app.js: the fill ends under the middle of the knob */
      if (RF) RF(rng); else rng.style.setProperty('--v', ((v - min) / (max - min || 1) * 100) + '%');
      rng.style.setProperty('--z', RF ? RF.at((zero - min) / (max - min || 1)) : ((zero - min) / (max - min || 1) * 100) + '%');
      if (d.activeElement !== val) val.value = fmt(v);
    }
    function set(v, how) {
      v = clamp(v);
      if (isNaN(v)) return;
      rng.value = v; paint();
      if (how === 'input' && o.onInput) o.onInput(v);
      if ((how === 'change' || how === 'commit') && o.onChange) o.onChange(v);
      if (how === 'commit' && o.onInput) o.onInput(v);
    }
    rng.addEventListener('input', function () { paint(); if (o.onInput) o.onInput(+rng.value); });
    rng.addEventListener('change', function () { if (o.onChange) o.onChange(+rng.value); });
    rng.addEventListener('keydown', function (e) {
      if (!e.shiftKey || !/^Arrow/.test(e.key)) return;
      e.preventDefault();
      set(+rng.value + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 10 : -10) * step, 'commit');
    });
    val.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); set(parseFloat(val.value), 'commit'); val.value = fmt(rng.value); val.select(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(+rng.value + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * step, 'commit'); val.value = fmt(rng.value); }
      else if (e.key === 'Escape') { val.value = fmt(rng.value); val.blur(); }
    });
    val.addEventListener('focus', function () { val.select(); });
    val.addEventListener('blur', function () { var n = parseFloat(val.value); if (!isNaN(n) && clamp(n) !== +rng.value) set(n, 'commit'); val.value = fmt(rng.value); });
    /* Double-click the label or the value: back to the default. */
    [lab, val].forEach(function (n) { n.addEventListener('dblclick', function (e) { e.preventDefault(); set(def, 'commit'); }); });
    rng.value = o.value != null ? o.value : def;
    paint();
    put(host, row);
    return { el: row, input: rng, value: function () { return +rng.value; }, set: function (v) { rng.value = clamp(v); paint(); } };
  }

  /* ---------------------------------------------------------------- swatches */
  function swatches(host, colors, o) {
    o = o || {};
    var max = o.max == null ? 16 : o.max;
    var row = el('div', 'pk-swatches', { role: 'group', 'aria-label': o.label || 'Colours' });
    var list = (colors || []).map(function (c) { return typeof c === 'string' ? { value: c, label: c } : c; });
    var limit = max - (o.picker ? 1 : 0);
    var btns = list.map(function (c, i) {
      var b = el('button', 'pk-sw' + (c.value === 'transparent' ? ' is-clear' : ''), { type: 'button', 'aria-label': c.label || c.value, title: c.label || c.value, 'data-c': c.value });
      if (c.value !== 'transparent') b.style.setProperty('--c', c.value);
      if (i >= limit) b.hidden = true;
      b.addEventListener('click', function () { set(c.value); if (o.onPick) o.onPick(c.value); });
      row.appendChild(b);
      return b;
    });
    if (o.picker) {
      var pk = el('button', 'pk-sw is-picker', { type: 'button', 'aria-label': 'More colours: open the picker', title: 'Pick any colour' });
      pk.addEventListener('click', function (e) { o.picker(pk, e); });
      row.appendChild(pk);
    }
    if (list.length > limit) {
      var more = el('button', 'pk-more pk-sw-more', { type: 'button', 'aria-expanded': 'false' }, 'More colours');
      more.addEventListener('click', function () {
        var open = more.getAttribute('aria-expanded') !== 'true';
        btns.forEach(function (b, i) { if (i >= limit) b.hidden = !open; });
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? 'Fewer colours' : 'More colours';
      });
      row.appendChild(more);
    }
    function set(v) { btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-c') === v)); }); }
    set(o.value);
    put(host, row);
    return { el: row, set: set };
  }

  /* ---------------------------------------------------------------- list rows */
  function row(host, o) {
    o = o || {};
    var r = el('div', 'pk-row' + (o.selected ? ' is-on' : ''), { 'data-id': o.id || null });
    var main = el('button', 'pk-row-main', { type: 'button', 'aria-pressed': o.selected != null ? String(!!o.selected) : null });
    help(main, o.help);
    if (o.thumb !== undefined) { var th = el('span', 'pk-row-th', { 'aria-hidden': 'true' }); var n = typeof o.thumb === 'string' && !/^\s*</.test(o.thumb) && !/[./]/.test(o.thumb) ? icon(o.thumb) : nodeOf(o.thumb); if (n) th.appendChild(n); main.appendChild(th); }
    main.appendChild(el('span', 'pk-row-name', null, o.name || ''));
    if (o.meta) main.appendChild(el('span', 'pk-row-meta', null, o.meta));
    if (o.onClick) main.addEventListener('click', function (e) { o.onClick(e, r); });
    r.appendChild(main);
    if (o.actions && o.actions.length) {
      var acts = el('span', 'pk-row-acts');
      o.actions.forEach(function (a) {
        var b = el('button', null, { type: 'button', 'aria-label': a.label, title: a.label, 'aria-pressed': a.pressed != null ? String(!!a.pressed) : null });
        b.appendChild(icon(a.icon));
        b.addEventListener('click', function (e) { e.stopPropagation(); if (a.onClick) a.onClick(e, b); });
        acts.appendChild(b);
      });
      r.appendChild(acts);
    }
    return put(host, r);
  }
  /* A list of rows; with onReorder(from, to) a row can be dragged (mouse at once; touch after a long press). */
  function list(host, rows, o) {
    o = o || {};
    var box = el('div', 'pk-list', { role: 'list' });
    rows.forEach(function (x) { row(box, x).setAttribute('role', 'listitem'); });
    if (o.onReorder) reorder(box, o.onReorder);
    return put(host, box);
  }
  function reorder(box, cb) {
    var drag = null;
    function rowsOf() { return [].slice.call(box.querySelectorAll(':scope > .pk-row')); }
    function clear() { rowsOf().forEach(function (r) { r.classList.remove('is-drop-before', 'is-drop-after', 'is-drag'); }); }
    box.addEventListener('pointerdown', function (e) {
      var r = e.target.closest('.pk-row');
      if (!r || e.target.closest('.pk-row-acts') || e.button > 0) return;
      drag = { row: r, from: rowsOf().indexOf(r), x: e.clientX, y: e.clientY, on: false, id: e.pointerId, t: Date.now(), touch: e.pointerType === 'touch' };
    });
    box.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.abs(e.clientY - drag.y) < 6) return;
        if (drag.touch && Date.now() - drag.t < 320) { drag = null; return; }
        drag.on = true; drag.row.classList.add('is-drag');
        try { box.setPointerCapture(e.pointerId); } catch (er) {}
      }
      e.preventDefault();
      clear(); drag.row.classList.add('is-drag');
      var list = rowsOf(), to = list.length;
      for (var i = 0; i < list.length; i++) { var rc = list[i].getBoundingClientRect(); if (e.clientY < rc.top + rc.height / 2) { to = i; break; } }
      drag.to = to;
      if (to < list.length) list[to].classList.add('is-drop-before'); else list[list.length - 1].classList.add('is-drop-after');
    });
    function end() {
      if (!drag) return;
      var g = drag; drag = null; clear();
      if (!g.on || g.to == null) return;
      var to = g.to > g.from ? g.to - 1 : g.to;
      if (to !== g.from) cb(g.from, to);
      box.addEventListener('click', function stop(ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
    }
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', function () { drag = null; clear(); });
  }

  /* ---------------------------------------------------------------- toast */
  var toastEl = null;
  function toast(msg, o) {
    o = o || {};
    var ms = o.ms || (o.action ? 6000 : 4000);
    var S = global.LEStudio;
    if (S && typeof S.toast === 'function' && d.getElementById('sx-toast')) { S.toast(msg, { action: o.action, done: o.done, ms: ms }); return; }
    if (!toastEl || !toastEl.isConnected) {
      toastEl = el('div', 'pk-toast', { role: 'status', 'aria-live': 'polite' });
      d.body.appendChild(toastEl);
      var sx = 0;
      toastEl.addEventListener('pointerdown', function (e) { sx = e.clientX; });
      /* A tap (not on the action) or a sideways swipe dismisses it. */
      toastEl.addEventListener('pointerup', function (e) { var dx = Math.abs(e.clientX - sx); if ((dx < 8 && !e.target.closest('button')) || dx > 40) hideToast(); });
    }
    toastEl.textContent = '';
    toastEl.classList.toggle('is-done', !!o.done);
    toastEl.appendChild(el('span', null, null, msg));
    if (o.action) {
      var b = el('button', 'pk-toast-act', { type: 'button' }, o.action.label);
      b.addEventListener('click', function (e) { e.stopPropagation(); hideToast(); (o.action.fn || o.action.onClick)(); });
      toastEl.appendChild(b);
    }
    toastEl.hidden = false;
    requestAnimationFrame(function () { toastEl.classList.add('is-on'); });
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(hideToast, ms);
  }
  function hideToast() { if (!toastEl) return; toastEl.classList.remove('is-on'); setTimeout(function () { if (toastEl && !toastEl.classList.contains('is-on')) toastEl.hidden = true; }, 240); }

  /* ---------------------------------------------------------------- popover and menu */
  var pop = null;
  function focusables(n) { return [].filter.call(n.querySelectorAll('button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'), visible); }
  function menu(items) {
    var m = el('div', 'pk-menu', { role: 'none' });
    (items || []).forEach(function (it) {
      if (!it || it.sep) { m.appendChild(el('hr', 'pk-menu-sep', { role: 'separator' })); return; }
      var b = el('button', 'pk-menu-row' + (it.danger ? ' is-danger' : ''), { type: 'button', role: it.checked != null ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': it.checked != null ? String(!!it.checked) : null, disabled: it.disabled || null });
      help(b, it.help);
      if (it.icon) b.appendChild(icon(it.icon));
      b.appendChild(el('span', null, null, it.label));
      if (it.kbd) b.appendChild(el('kbd', null, null, it.kbd));
      b.addEventListener('click', function (e) { closePop(true); if (it.onClick) it.onClick(e); });
      m.appendChild(b);
    });
    return m;
  }
  function placePop(p, anchor) {
    var r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, vw = innerWidth, vh = innerHeight;
    var left = Math.min(Math.max(8, r.left), vw - w - 8), top = r.bottom + 6, below = true;
    if (top + h > vh - 8 && r.top - 6 - h > 8) { top = r.top - 6 - h; below = false; }
    top = Math.max(8, Math.min(top, vh - h - 8));
    p.style.left = Math.round(left) + 'px'; p.style.top = Math.round(top) + 'px';
    p.style.setProperty('--pk-origin', (below ? 'top ' : 'bottom ') + (left + w / 2 < r.left + r.width / 2 ? 'right' : 'left'));
  }
  function popover(anchor, content, o) {
    o = o || {};
    closePop(false);
    var isMenu = o.menu != null ? o.menu : !!(content && content.classList && content.classList.contains('pk-menu'));
    var p = el('div', 'pk-pop', { role: isMenu ? 'menu' : 'dialog', 'aria-label': o.title || (anchor && anchor.getAttribute('aria-label')) || null, tabindex: '-1' });
    if (o.title && !isMenu) {
      var hd = el('div', 'pk-pop-h');
      hd.appendChild(el('span', null, null, o.title));
      var x = el('button', 'pk-iconbtn', { type: 'button', 'aria-label': 'Close' }); x.appendChild(icon('x')); x.onclick = function () { closePop(true); };
      hd.appendChild(x);
      p.appendChild(hd);
    }
    p.appendChild(nodeOf(content) || el('div'));
    d.body.appendChild(p);
    placePop(p, anchor);
    if (anchor) anchor.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(function () { p.classList.add('is-on'); });
    var f = focusables(p);
    try { (isMenu ? f[0] : (f.filter(function (n) { return n.tagName !== 'BUTTON' || !n.closest('.pk-pop-h'); })[0] || f[0]) || p).focus({ preventScroll: true }); } catch (e) {}
    pop = { el: p, anchor: anchor, o: o, menu: isMenu };
    return { el: p, close: function () { closePop(true); } };
  }
  function closePop(refocus) {
    if (!pop) return;
    var g = pop; pop = null;
    g.el.classList.remove('is-on');
    if (g.anchor) g.anchor.setAttribute('aria-expanded', 'false');
    setTimeout(function () { g.el.remove(); }, reduced() ? 0 : 130);
    if (refocus && g.anchor && g.anchor.isConnected) try { g.anchor.focus({ preventScroll: true }); } catch (e) {}
    if (g.o.onClose) try { g.o.onClose(); } catch (e) {}
  }
  function onPopKey(e) {
    if (!pop) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
    var f = focusables(pop.el), i = f.indexOf(d.activeElement);
    if (pop.menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      var j = e.key === 'Home' ? 0 : e.key === 'End' ? f.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length;
      if (f[j]) f[j].focus();
    } else if (e.key === 'Tab') {
      if (pop.menu) { closePop(true); return; }
      if (!f.length) return;
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }
  function onPopDown(e) { if (pop && !pop.el.contains(e.target) && !(pop.anchor && pop.anchor.contains(e.target))) closePop(false); }

  /* ---------------------------------------------------------------- bottom sheet */
  function sheet(content, o) {
    o = o || {};
    var wrap = el('div', 'pk-sheet-wrap');
    var scrim = el('div', 'pk-sheet-scrim', { 'aria-hidden': 'true' });
    var sh = el('div', 'pk-sheet pk-panel', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || null, tabindex: '-1' });
    var grip = el('div', 'pk-sheet-grip', { 'aria-hidden': 'true' });
    var head = el('div', 'pk-head');
    head.appendChild(el('h2', 'pk-title', null, o.title || ''));
    var x = el('button', 'pk-iconbtn has-label', { type: 'button', 'aria-label': 'Close', title: 'Close' }); x.appendChild(icon('x')); x.appendChild(el('span', null, null, 'Close'));
    head.appendChild(x);
    var body = el('div', 'pk-body');
    var c = nodeOf(content); if (c) body.appendChild(c);
    sh.appendChild(grip); sh.appendChild(head); sh.appendChild(body);
    wrap.appendChild(scrim); wrap.appendChild(sh);
    d.body.appendChild(wrap);
    d.documentElement.classList.add('pk-sheet-open');
    bind(body);
    var opener = d.activeElement, cur = o.detent || 'half';
    /* With LE.motion (le-motion.js) the sheet moves by transform and by the shared sheet rules (LE.motion.grab): it follows
       the finger from the grip or the header, and from the content (below full a drag up raises it before the content
       scrolls; a drag down on content at its top lowers it); it rests at peek, half or full, and closes when pulled or flicked
       down. Without it, the grip and the header drag it as before. */
    var M = global.LE && global.LE.motion, drv = M && M.sheet && M.grab ? M.sheet(sh, { max: function () { return px('full'); } }) : null;
    function px(name) { var vh = innerHeight; return name === 'peek' ? 140 : name === 'full' ? Math.round(vh * 0.92) : Math.round(vh * 0.56); }
    function snap(name, fl) {
      cur = name; sh.setAttribute('data-detent', name);
      if (drv && wrap.classList.contains('is-on')) drv.snap(px(name), { velocity: fl && fl.velocity });
      else sh.style.setProperty('--pk-sheet-h', px(name) + 'px');
    }
    function close() {
      wrap.classList.remove('is-on');
      d.removeEventListener('keydown', key, true);
      setTimeout(function () { wrap.remove(); if (!d.querySelector('.pk-sheet-wrap')) d.documentElement.classList.remove('pk-sheet-open'); }, reduced() ? 0 : 330);
      if (opener && opener.isConnected) try { opener.focus({ preventScroll: true }); } catch (e) {}
      if (o.onClose) try { o.onClose(); } catch (e) {}
    }
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') { var f = focusables(sh), i = f.indexOf(d.activeElement); if (!f.length) return; if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    }
    x.onclick = close; scrim.onclick = close;
    d.addEventListener('keydown', key, true);
    if (drv) {
      M.grab({
        sheet: drv, handles: [grip, head], host: sh, body: body,
        on: function () { return wrap.classList.contains('is-on'); },
        sizes: function () { return { peek: px('peek'), half: px('half'), full: px('full') }; },
        at: function () { return cur; },
        go: function (name, fl) { snap(name, fl); },
        close: function (fl) { drv.snap(0, { velocity: fl.velocity, done: close }); }
      });
    } else {
      /* Dragging the grip or the header: the sheet follows the finger, then snaps to the nearest detent (or closes). */
      var dg = null;
      var down = function (e) { if (e.target.closest('button')) return; dg = { y: e.clientY, h: sh.getBoundingClientRect().height, t: Date.now() }; sh.classList.add('is-drag'); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) {} };
      var move = function (e) { if (!dg) return; var hh = Math.max(60, Math.min(innerHeight * 0.92, dg.h - (e.clientY - dg.y))); sh.style.setProperty('--pk-sheet-h', hh + 'px'); };
      var up = function (e) {
        if (!dg) return;
        var hh = sh.getBoundingClientRect().height, v = (e.clientY - dg.y) / Math.max(1, Date.now() - dg.t);
        sh.classList.remove('is-drag'); dg = null;
        if (hh < px('peek') - 50 || v > 1.2 && cur === 'peek') { close(); return; }
        var names = ['peek', 'half', 'full'];
        if (Math.abs(v) > 0.6) { var k = names.indexOf(cur) + (v < 0 ? 1 : -1); if (k < 0) { close(); return; } snap(names[Math.min(2, k)]); return; }
        snap(names.reduce(function (a, b) { return Math.abs(px(b) - hh) < Math.abs(px(a) - hh) ? b : a; }));
      };
      [grip, head].forEach(function (n) { n.addEventListener('pointerdown', down); n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); });
    }
    snap(cur);
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('is-on'); var f = focusables(body)[0]; try { (f || sh).focus({ preventScroll: true }); } catch (e) {} }); });
    return { el: sh, body: body, head: head, snap: snap, close: close };
  }

  /* ---------------------------------------------------------------- start */
  function init() {
    bindAll();
    d.addEventListener('input', onSearchInput, true);
    d.addEventListener('focusin', function (e) { onSearchInput(e); var b = e.target && e.target.closest && e.target.closest('.sx-panel-body, .ps-panel-body'); if (b) bind(b); }, true);
    global.addEventListener('keydown', onKey, true);
    global.addEventListener('keydown', onPopKey, true);
    d.addEventListener('keydown', onBackKey);
    d.addEventListener('pointerdown', onPopDown, true);
    d.addEventListener('scroll', function (e) { var n = e.target; if (n && n.classList && n.classList.contains('pk-chips')) fade(n); }, true);
    global.addEventListener('resize', function () { bound.forEach(update); if (pop) closePop(false); });
    /* The studio opens and re-renders its panel: refresh the state once it has drawn. */
    d.addEventListener('le-panel-resize', function () { bound.forEach(update); });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();

  LE.pk = {
    version: 1,
    header: header, sticky: sticky, search: search, seg: seg, chips: chips, section: section, tiles: tiles, grid: grid,
    drill: drill, back: back, depth: depth, push: drill, pop: back, popTo: popTo, path: path, stack: stack, shelf: shelf, empty: empty, footer: footer, slider: slider, swatches: swatches,
    row: row, list: list, toast: toast, popover: popover, menu: menu, closePopover: function () { closePop(true); }, sheet: sheet,
    bind: bind, refresh: function (x) { var b = bodyOf(x); if (b) { bind(b); update(b); } else bound.forEach(update); }, icon: icon
  };
})(window);
