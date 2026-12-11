/* Studio dialogs ("labs"): the shared shell and controls for every big maker dialog in the Design Studio (Word art, Mockup,
   Shape studio, Pattern maker). Styles: assets/css/studio-lab.css. Contract and usage: docs/STUDIO-LAB.md.

   LE.lab.open(c, { title, sub, primary: { label, run }, actions: [{ label, icon, run }], lib: true })
     → { card, body, root, lib, stage, canvas, stagebar, insp, foot, footLeft, footRight, setSub(text), tab(name), close() }
   LE.lab.section(parent, title, { open, key, reset }) → the section's body element
   LE.lab.field(parent, label, control, { hint, value }) → { el, setValue(text) }
   LE.lab.seg(parent, [[value, label]...], current, onChange) → { el, set(value) }
   LE.lab.btn(label, { icon, kind: 'primary'|'ghost', size: 'sm'|'lg', run }) → button
   LE.lab.tiles(parent, items, { list, current, onPick }) → { el, set(id) }       items: { id, name, sub, pic (url|element) }
   LE.lab.fontPicker(parent, { value, onChange, sample }) → { el, set(family) }   every family in LE.fonts (library and originals)
   LE.lab.shapePicker(parent, shapes, { value, onChange }) → { el, set(id) }      shapes: { id, name, svg (inner markup, viewBox 0 0 100 100) }
   Vanilla ES2018, no network beyond the font library's own on-demand faces. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.lab) return;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var ICON = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    library: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5L5 20"/>'
  };
  function icon(name) { return ICON[name] ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>' : ''; }

  function btn(label, o) {
    o = o || {};
    var b = el('button', 'sx-lab-btn' + (o.kind ? ' is-' + o.kind : '') + (o.size ? ' is-' + o.size : ''));
    b.type = 'button';
    b.innerHTML = icon(o.icon);
    b.appendChild(el('span', null, label));
    if (o.title) b.title = o.title;
    if (o.run) b.addEventListener('click', function (e) { o.run(e, b); });
    return b;
  }

  /* Phone (760 px and narrower): the tabs and the Library | Settings pane are one bottom sheet over the stage, with a grip.
     It rests at peek (the stage gets most of the screen), half (the stage on top, as before) or full (the whole dialog, for a
     long list); it follows the finger and moves by the shared sheet rules (LE.motion.sheet and LE.motion.grab, le-motion.js):
     below full a drag up on the list raises the sheet first, at full the list scrolls, and a drag down on a list at its top
     lowers it. The stage fills what the sheet leaves (--lab-sheet-h, written when the sheet rests). On wider screens the panes
     are the grid columns they always were (the sheet wrapper only exists on a phone, so the reading order there is unchanged).
     A list that opens inside the pane (the font picker) sends sx-lab-expand: the sheet goes to full while it is open and back
     when it closes. Returns { at(), go(name) }. */
  function phoneSheet(root, lib, stage, tabs, insp, hasLib) {
    var mq = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
    var wrap = el('div', 'sx-lab-sheet');
    var grip = el('div', 'sx-lab-grip'); grip.innerHTML = '<i></i>';
    grip.setAttribute('role', 'button'); grip.setAttribute('tabindex', '-1'); grip.setAttribute('aria-label', 'Resize panel');
    var M = LE.motion, drv = null, at = 'half', back = null;
    /* a phone on its side (short and wide): the stage and the pane sit side by side (studio-lab.css), so nothing is dragged */
    var mqSide = window.matchMedia ? window.matchMedia('(max-width: 760px) and (max-height: 480px) and (orientation: landscape)') : null;
    function on() { return !!mq && mq.matches && root.isConnected && !(mqSide && mqSide.matches); }
    function sizes() {
      var L = root.clientHeight, top = Math.round(wrap.querySelector('.sx-lab-tabs').offsetHeight + grip.offsetHeight);
      var stageH = Math.round(Math.min(window.innerHeight * 0.5, L * 0.6));   /* the picture gets half the screen */
      /* Full is the whole screen but a sliver, like every other drawer on a phone (le-studio.js sheetSizes): it rides up over
         the dialog's title row; the footer with Add stays under it. A maker that keeps its Add in the title row on a phone
         (the shape studio) keeps that row: there full is the room under it. */
      var card = root.closest ? root.closest('.sx-modal-card') : null, headAdd = card && card.querySelector('.sx-modal-head .sx-lab-btn.is-primary');
      var full = headAdd && headAdd.offsetParent ? L : Math.max(L, Math.round(root.getBoundingClientRect().bottom - 8));
      return { peek: Math.max(top + 120, Math.round(L * 0.3)), half: Math.max(top + 160, L - stageH + 20), full: full };
    }
    function go(name, fl) {
      at = name;
      root.setAttribute('data-sheet', name);
      var px = sizes()[name];
      if (drv) drv.snap(px, { velocity: fl && fl.velocity }); else root.style.setProperty('--lab-sheet-h', px + 'px');
    }
    function lay(phone) {
      if (phone && wrap.parentNode !== root) {
        wrap.appendChild(grip); wrap.appendChild(tabs); if (hasLib) wrap.appendChild(lib); wrap.appendChild(insp);
        root.appendChild(wrap);
        root.classList.add('is-sheet');
        if (!drv && M && M.sheet && M.grab) {
          drv = M.sheet(wrap, { root: root, prop: '--lab-sheet-h', max: function () { return sizes().full; } });
          M.grab({
            sheet: drv, handles: [grip, tabs], host: wrap,
            body: function () { return root.getAttribute('data-tab') === 'library' && hasLib ? lib : insp; },
            on: on, sizes: sizes, at: function () { return at; }, go: go
          });
        }
        root.setAttribute('data-sheet', at);
        if (drv) { drv.forget(); drv.jump(sizes()[at]); } else go(at);   /* it opens where it rests: no travel */
      } else if (!phone && wrap.parentNode === root) {
        if (hasLib) root.insertBefore(lib, root.firstChild);
        root.appendChild(tabs); root.appendChild(insp);   /* the order they always had: library, stage, tabs, settings */
        root.removeChild(wrap);
        root.classList.remove('is-sheet');
        root.removeAttribute('data-sheet');
        root.style.removeProperty('--lab-sheet-h');
      }
    }
    lay(on());
    /* The sheet's top, as on every phone drawer (studio-shell.css, "The sheet's top"): scrolled down, the rows that stay at
       the top of a pane (search, chips) slide away and the list has the whole sheet; scrolled up a little, they are back. */
    [lib, insp].forEach(function (pane) {
      var topY = 0, away = function (v) { if (root.classList.contains('is-top-away') !== v) root.classList.toggle('is-top-away', v); };
      pane.addEventListener('scroll', function () {
        var y = pane.scrollTop, dy = y - topY;
        if (!on()) { topY = y; away(false); return; }
        if (y < 72) { topY = y; away(false); return; }
        if (Math.abs(dy) < 8) return;   /* a resting finger trembles */
        topY = y;
        var a = document.activeElement;
        if (dy > 0 && a && a.matches && a.matches('input, textarea') && a.closest('.sx-lab-pane-top, .sx-lab-search') && pane.contains(a)) return;   /* typing a search: it stays */
        away(dy > 0);
      }, { passive: true });
      pane.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('.sx-lab-pane-top, .sx-lab-search, .sx-lab-chips')) away(false); });
    });
    root.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.sx-lab-tabs')) root.classList.remove('is-top-away'); });
    function changed() { if (!root.isConnected) { if (mq.removeEventListener) mq.removeEventListener('change', changed); else mq.removeListener(changed); return; } lay(mq.matches); }
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', changed); else mq.addListener(changed); }
    /* the dialog's room changed (the footer filled in after opening, a turn of the phone, the keyboard): the same size,
       measured again, at once */
    var lastL = 0;
    function refit() { var L = root.clientHeight; if (!on() || !drv || drv.moving() || Math.abs(L - lastL) < 1) return; lastL = L; drv.forget(); drv.jump(sizes()[at]); }
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () { if (!root.isConnected) { ro.disconnect(); return; } refit(); }); ro.observe(root); }
    else window.addEventListener('resize', function fit() { if (!root.isConnected) { window.removeEventListener('resize', fit); return; } refit(); });
    root.addEventListener('sx-lab-expand', function (e) {
      if (!on()) return;
      if (e.detail && e.detail.open) {
        if (at !== 'full') { back = at; go('full'); }
        /* the list's search to the top of the pane: the list fills the sheet under it */
        var pane = e.target.closest('.sx-lab-lib, .sx-lab-insp'), to = e.target.querySelector('.sx-lab-search') || e.target;
        if (pane) pane.scrollTop += to.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
      } else if (back) { var b = back; back = null; go(b); }
    });
    return { at: function () { return on() ? at : null; }, go: function (name) { if (on()) go(name); } };
  }

  /* The dialog. Uses the studio's own modal (c.openModal) so focus, Escape and Close behave like every other dialog. */
  function open(c, o) {
    o = o || {};
    var root = el('div', 'sx-lab' + (o.lib === false ? ' no-lib' : ''));
    var tabs = el('div', 'sx-lab-tabs'); tabs.setAttribute('role', 'tablist');
    var lib = el('aside', 'sx-lab-lib'); lib.setAttribute('aria-label', o.libLabel || 'Library');
    var stage = el('section', 'sx-lab-stage'); stage.setAttribute('aria-label', 'Preview');
    var canvas = el('div', 'sx-lab-stage-canvas' + (o.checker ? ' is-checker' : ''));
    var stagebar = el('div', 'sx-lab-stagebar');
    var insp = el('aside', 'sx-lab-insp'); insp.setAttribute('aria-label', o.inspLabel || 'Settings');
    stage.appendChild(canvas); stage.appendChild(stagebar);
    if (o.lib !== false) root.appendChild(lib);
    root.appendChild(stage);
    root.appendChild(tabs);
    root.appendChild(insp);
    /* Phone tabs: Library | Settings (just Settings when there is no library). */
    function tab(name) {
      root.dataset.tab = name;
      Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
    }
    [['library', o.libLabel || 'Library'], ['settings', o.inspLabel || 'Settings']].forEach(function (t) {
      if (t[0] === 'library' && o.lib === false) return;
      var b = el('button', null, t[1]); b.type = 'button'; b.dataset.tab = t[0]; b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { tab(t[0]); });
      tabs.appendChild(b);
    });
    tab(o.lib === false ? 'settings' : (o.startTab || 'library'));

    var body = c.openModal(o.title, root, { big: true });
    var card = body.closest('.sx-modal-card');
    card.classList.add('is-lab');
    if (o.cls) card.classList.add(o.cls);
    var head = card.querySelector('.sx-modal-head');
    var sub = el('div', 'sx-lab-head-sub', o.sub || '');
    var actions = el('div', 'sx-lab-head-actions');
    head.insertBefore(sub, head.lastElementChild);
    head.insertBefore(actions, head.lastElementChild);
    (o.actions || []).forEach(function (a) { actions.appendChild(btn(a.label, { icon: a.icon, run: a.run, kind: a.kind })); });
    var primary = null;
    if (o.primary) { primary = btn(o.primary.label, { icon: o.primary.icon || 'plus', kind: 'primary', run: o.primary.run }); actions.appendChild(primary); }
    var foot = c.modalFoot ? c.modalFoot() : null;
    var footLeft = el('div', 'sx-lab-foot-left'), footRight = el('div', 'sx-lab-foot-right');
    if (foot && o.foot !== false) { foot.appendChild(footLeft); foot.appendChild(footRight); } else if (foot) foot.remove();
    var sheet = phoneSheet(root, lib, stage, tabs, insp, o.lib !== false);
    return {
      card: card, body: body, root: root, lib: lib, stage: stage, canvas: canvas, stagebar: stagebar, insp: insp,
      foot: foot, footLeft: footLeft, footRight: footRight, head: head, actions: actions, primary: primary,
      setSub: function (t) { sub.textContent = t || ''; }, tab: tab,
      openLib: function (on) { root.classList.toggle('lib-open', on !== false); },
      sheet: sheet,
      close: function () { var x = card.querySelector('[data-close]'); if (x) x.click(); }
    };
  }

  /* A collapsible section of the inspector. key: the most important section (tinted, always open). */
  function section(parent, title, o) {
    o = o || {};
    var d = el(o.key ? 'section' : 'details', 'sx-lab-sec' + (o.key ? ' is-key' : ''));
    var h = el(o.key ? 'div' : 'summary', o.key ? 'sx-lab-sec-h' : null);
    h.appendChild(el('span', null, title));
    if (o.reset) {
      var r = el('button', 'sx-lab-reset', 'Reset'); r.type = 'button';
      r.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); o.reset(); });
      h.appendChild(r);
    }
    var b = el('div', 'sx-lab-sec-b');
    d.appendChild(h); d.appendChild(b);
    if (!o.key && o.open !== false) d.open = true;
    parent.appendChild(d);
    return b;
  }

  function field(parent, label, control, o) {
    o = o || {};
    var f = el('div', 'sx-lab-field');
    var l = el('label', null); l.appendChild(el('span', null, label));
    var out = null;
    if (o.value != null) { out = el('output', null, String(o.value)); l.appendChild(out); }
    if (control && control.id) l.htmlFor = control.id;
    f.appendChild(l);
    if (control) f.appendChild(control);
    if (o.hint) f.appendChild(el('p', 'sx-lab-hint', o.hint));
    parent.appendChild(f);
    return { el: f, setValue: function (t) { if (out) out.textContent = t; } };
  }

  function seg(parent, options, current, onChange) {
    var s = el('div', 'sx-lab-seg'); s.setAttribute('role', 'group');
    function set(v) { current = v; Array.prototype.forEach.call(s.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); }); }
    options.forEach(function (o) {
      var b = el('button', null, o[1]); b.type = 'button'; b.dataset.v = String(o[0]); if (o[2]) b.title = o[2];
      b.addEventListener('click', function () { set(o[0]); if (onChange) onChange(o[0]); });
      s.appendChild(b);
    });
    set(current);
    if (parent) parent.appendChild(s);
    return { el: s, set: set };
  }

  function tiles(parent, items, o) {
    o = o || {};
    var g = el('div', 'sx-lab-tiles' + (o.list ? ' is-list' : ''));
    function set(id) { Array.prototype.forEach.call(g.children, function (t) { t.setAttribute('aria-pressed', String(t.dataset.id === String(id))); }); }
    items.forEach(function (it) {
      var t = el('button', 'sx-lab-tile'); t.type = 'button'; t.dataset.id = it.id;
      var pic = el('span', 'sx-lab-tile-pic');
      if (typeof it.pic === 'string') { var im = el('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = it.pic; pic.appendChild(im); }
      else if (it.pic) pic.appendChild(it.pic);
      else pic.classList.add('is-loading');
      t.appendChild(pic);
      var txt = o.list ? el('span') : t;
      txt.appendChild(el('span', 'sx-lab-tile-name', it.name));
      if (it.sub) txt.appendChild(el('span', 'sx-lab-tile-sub', it.sub));
      if (o.list) { txt.style.display = 'grid'; t.appendChild(txt); }
      t.setAttribute('aria-label', it.name + (it.sub ? ', ' + it.sub : ''));
      t.addEventListener('click', function () { set(it.id); if (o.onPick) o.onPick(it); });
      g.appendChild(t);
    });
    if (o.current != null) set(o.current);
    if (parent) parent.appendChild(g);
    return { el: g, set: set };
  }

  /* Font picker: the current family shown in its own face; a click opens a searchable list of every family in the font
     library (the bundled set, the library and JustEdit originals), grouped by style, each name drawn in its face as it
     scrolls into view. */
  function fontPicker(parent, o) {
    o = o || {};
    var wrap = el('div', 'sx-lab-fontlist');
    var cur = el('button', 'sx-lab-font'); cur.type = 'button'; cur.setAttribute('aria-haspopup', 'listbox'); cur.setAttribute('aria-expanded', 'false');
    var nm = el('span', 'sx-lab-font-name'); var hint = el('small', null, 'Change');
    cur.appendChild(nm); cur.appendChild(hint);
    wrap.appendChild(cur);
    var panel = el('div'); panel.hidden = true; panel.style.display = 'none'; panel.style.gap = '8px';   /* display follows hidden (an inline display would override it) */
    var search = el('div', 'sx-lab-search'); search.innerHTML = icon('search');
    var q = el('input'); q.type = 'search'; q.placeholder = 'Search ' + 'fonts'; q.setAttribute('aria-label', 'Search fonts'); search.appendChild(q);
    var chips = el('div', 'sx-lab-chips');
    var items = el('div', 'sx-lab-fontitems sx-lab-fontlist-items'); items.setAttribute('role', 'listbox'); items.setAttribute('aria-label', 'Fonts');
    panel.appendChild(search); panel.appendChild(chips); panel.appendChild(items);
    wrap.appendChild(panel);
    var value = o.value || 'Inter', filter = 'all', io = null;
    function faceOf(family) { var F = LE.fonts; var p = F && F.previewName ? F.previewName(family) : null; return p ? "'" + p + "', '" + family + "', system-ui" : "'" + family + "', system-ui"; }
    function show(family) {
      nm.textContent = family; nm.style.fontFamily = "'" + family + "', system-ui";
      var F = LE.fonts; if (F && F.load) F.load(family, { weights: [400, 700] }).catch(function () {});
    }
    function list() {
      var F = LE.fonts; if (!F || !F.list) return [];
      var all = F.search ? F.search(q.value || '') : F.list({});
      if (filter !== 'all') all = all.filter(function (f) { return (f.style || f.category || '') === filter || (filter === 'originals' && (f.original || /originals/i.test(f.source || ''))); });
      return all;
    }
    function draw() {
      items.innerHTML = '';
      if (io) io.disconnect();
      io = 'IntersectionObserver' in window ? new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          if (!en.isIntersecting) return; io.unobserve(en.target);
          var fam = en.target.dataset.family, F = LE.fonts;
          if (F && F.preview) Promise.resolve(F.preview(fam)).catch(function () {}).then(function () { en.target.firstChild.style.fontFamily = faceOf(fam); });
          else en.target.firstChild.style.fontFamily = faceOf(fam);
        });
      }, { root: getComputedStyle(items).overflowY === 'visible' ? null : items, rootMargin: '120px' }) : null;   /* on a phone sheet the list is not a box of its own */
      var res = list().slice(0, 600);
      if (!res.length) { items.appendChild(el('div', 'sx-lab-empty', 'No fonts match. Try another word.')); return; }
      res.forEach(function (f) {
        var fam = f.family || f.name || f;
        var b = el('button', 'sx-lab-fontitem'); b.type = 'button'; b.dataset.family = fam; b.setAttribute('role', 'option');
        b.setAttribute('aria-pressed', String(fam === value)); b.setAttribute('aria-selected', String(fam === value));
        var s = el('span', 'sx-lab-fontitem-sample', o.sample ? o.sample + '  ·  ' + fam : fam);
        b.appendChild(s);
        var tag = f.styleLabel || (LE.fonts && LE.fonts.labels && LE.fonts.labels.style ? LE.fonts.labels.style[f.style] : '') || '';
        if (tag) b.appendChild(el('small', null, tag));
        b.addEventListener('click', function () { set(fam); toggle(false); if (o.onChange) o.onChange(fam); });
        items.appendChild(b);
        if (io) io.observe(b); else s.style.fontFamily = faceOf(fam);
      });
    }
    function chipsDraw() {
      chips.innerHTML = '';
      var F = LE.fonts, labels = (F && F.labels && F.labels.style) || {};
      var opts = [['all', 'All']].concat(Object.keys(labels).map(function (k) { return [k, labels[k]]; }));
      opts.forEach(function (op) {
        var b = el('button', 'sx-lab-chip', op[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(filter === op[0]));
        b.addEventListener('click', function () { filter = op[0]; chipsDraw(); draw(); });
        chips.appendChild(b);
      });
    }
    function toggle(on) {
      panel.hidden = !on; panel.style.display = on ? 'grid' : 'none'; cur.setAttribute('aria-expanded', String(on));
      if (on) {
        var F = LE.fonts;
        /* (no keyboard on a touch screen unasked: it would cover the list) */
        Promise.resolve(F && F.ready ? F.ready() : null).then(function () { chipsDraw(); draw(); if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) q.focus(); });
      }
      /* a phone sheet gives the list the whole screen while it is open (phoneSheet) */
      try { wrap.dispatchEvent(new CustomEvent('sx-lab-expand', { bubbles: true, detail: { open: !!on } })); } catch (e) {}
    }
    var t = 0;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(draw, 90); });
    cur.addEventListener('click', function () { toggle(panel.hidden); });
    function set(f) { value = f; show(f); Array.prototype.forEach.call(items.children, function (b) { if (b.dataset) { b.setAttribute('aria-pressed', String(b.dataset.family === f)); b.setAttribute('aria-selected', String(b.dataset.family === f)); } }); }
    set(value);
    if (parent) parent.appendChild(wrap);
    return { el: wrap, set: set, open: function () { toggle(true); } };
  }

  /* Shape picker: square tiles of silhouettes (viewBox 0 0 100 100), with an optional search and group filter. */
  function shapePicker(parent, shapes, o) {
    o = o || {};
    var wrap = el('div'); wrap.style.display = 'grid'; wrap.style.gap = '10px';
    var search = null, q = null;
    if (shapes.length > 24) {
      search = el('div', 'sx-lab-search'); search.innerHTML = icon('search');
      q = el('input'); q.type = 'search'; q.placeholder = 'Search shapes'; q.setAttribute('aria-label', 'Search shapes'); search.appendChild(q);
      wrap.appendChild(search);
    }
    var groups = [];
    shapes.forEach(function (s) { if (s.group && groups.indexOf(s.group) < 0) groups.push(s.group); });
    var filter = 'all', chips = null;
    if (groups.length > 1) { chips = el('div', 'sx-lab-chips'); wrap.appendChild(chips); }
    var grid = el('div', 'sx-lab-shapes'); wrap.appendChild(grid);
    var value = o.value;
    function draw() {
      grid.innerHTML = '';
      var ql = q ? q.value.trim().toLowerCase() : '';
      var res = shapes.filter(function (s) { return (filter === 'all' || s.group === filter) && (!ql || (s.name + ' ' + (s.words || '')).toLowerCase().indexOf(ql) >= 0); });
      if (!res.length) { grid.appendChild(el('div', 'sx-lab-empty', 'No shapes match.')); return; }
      res.forEach(function (s) {
        var b = el('button', 'sx-lab-shape'); b.type = 'button'; b.dataset.id = s.id; b.title = s.name; b.setAttribute('aria-label', s.name);
        b.setAttribute('aria-pressed', String(s.id === value));
        b.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + s.svg + '</svg>';
        b.addEventListener('click', function () { set(s.id); if (o.onChange) o.onChange(s); });
        grid.appendChild(b);
      });
    }
    function chipsDraw() {
      if (!chips) return;
      chips.innerHTML = '';
      [['all', 'All']].concat(groups.map(function (g) { return [g, g]; })).forEach(function (op) {
        var b = el('button', 'sx-lab-chip', op[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(filter === op[0]));
        b.addEventListener('click', function () { filter = op[0]; chipsDraw(); draw(); });
        chips.appendChild(b);
      });
    }
    if (q) { var t = 0; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(draw, 80); }); }
    function set(id) { value = id; Array.prototype.forEach.call(grid.children, function (b) { if (b.dataset) b.setAttribute('aria-pressed', String(b.dataset.id === id)); }); }
    chipsDraw(); draw();
    if (parent) parent.appendChild(wrap);
    return { el: wrap, set: set };
  }

  LE.lab = { open: open, section: section, field: field, seg: seg, btn: btn, tiles: tiles, fontPicker: fontPicker, shapePicker: shapePicker, icon: icon, el: el };
})();
