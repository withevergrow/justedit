/* Menu maker: the form's table editor (studio only, loaded by makers/menu.js when its form opens).
   Sections and items as rows you can type into, drag to reorder (pointer, touch or Alt+arrow keys on the handle),
   dietary chips, paste from a spreadsheet or document, a CSV or Excel file. Everything it does ends up in
   form.values.items (plain rows in the maker's column order), so build() and doc.maker never see the editor.
   Also reads LE.profile (the business profile, when there is one) to fill in a fresh form. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;
  var NC = 7;
  var CHIPS = [['veg', 'Veg'], ['nonveg', 'Non-veg'], ['egg', 'Egg'], ['vegan', 'Vegan'], ['gf', 'Gluten-free'], ['df', 'Dairy-free'], ['nuts', 'Nuts'], ['dairy', 'Dairy'], ['spicy', 'Spicy'], ['hot', 'Very spicy'], ['chef', 'Chef’s pick'], ['new', 'New']];
  var GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="currentColor"><circle cx="5.5" cy="3.5" r="1.3"/><circle cx="10.5" cy="3.5" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12.5" r="1.3"/><circle cx="10.5" cy="12.5" r="1.3"/></g></svg>';
  var MORE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var DEL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function str(s) { return s == null ? '' : String(s).trim(); }
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; return r && r.charAt(r.length - 1) !== '/' ? r + '/' : r; }
  function loadCss() {
    if (document.querySelector('link[data-mk-css="menu"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = root() + 'assets/css/makers-menu.css'; l.setAttribute('data-mk-css', 'menu');
    document.head.appendChild(l);
  }

  /* Rows (plain or packed) ⇄ sections of items. */
  function toSections(items) {
    var out = [], at = {}, cur = '';
    M.table.unpack(items || [], NC).forEach(function (r) {
      if (r[3]) cur = r[3];
      if (!(cur in at)) { at[cur] = out.length; out.push({ name: cur, items: [] }); }
      if (r[0] || r[1] || r[2]) out[at[cur]].items.push({ name: r[0], price: r[1], desc: r[2], tags: r[4], dur: r[5], photo: r[6], open: false });
    });
    return out;
  }
  function toRows(secs) {
    var rows = [];
    secs.forEach(function (s) {
      if (!s.items.length && s.name) rows.push(['', '', '', s.name, '', '', '']);
      s.items.forEach(function (it) { rows.push([str(it.name), str(it.price), str(it.desc), str(s.name), str(it.tags), str(it.dur), str(it.photo)]); });
    });
    return rows.filter(function (r) { return r.some(Boolean); });
  }

  /* The business profile (assets/js/le-profile.js, when present), read defensively: any shape, any failure ignored. */
  function profile() {
    try {
      var P = LE.profile;
      if (!P) return null;
      var d = typeof P.get === 'function' ? P.get() : P.data || P.current || null;
      return d && typeof d === 'object' && typeof d.then !== 'function' ? d : null;
    } catch (e) { return null; }
  }
  function fromProfile(form) {
    var p = profile();
    if (!p || form.edit) return false;
    var v = form.values, sample = (form.m.sample && form.m.sample.values) || {}, changed = false;
    function pick() { for (var i = 0; i < arguments.length; i++) { var x = p[arguments[i]]; if (typeof x === 'string' && x.trim()) return x.trim(); } return ''; }
    function put(key, val, max) {
      if (!val || (v[key] != null && v[key] !== sample[key])) return;
      v[key] = String(val).slice(0, max); changed = true;
    }
    put('business', pick('business', 'businessName', 'name', 'company'), 48);
    put('tagline', pick('tagline', 'slogan'), 70);
    put('address', pick('address', 'street'), 90);
    put('phone', pick('phone', 'tel', 'telephone'), 30);
    put('social', pick('social', 'instagram', 'website', 'site', 'url'), 90);
    var h = pick('hours', 'openingHours');
    if (h) put('hours', h.split(/\n/).slice(0, 4).join('\n'), 240);
    var logo = pick('logo', 'logoId', 'logoAsset');
    if (logo && /^[\w:.-]{1,80}$/.test(logo) && !v.logo) { v.logo = logo; changed = true; }
    var accent = pick('accent', 'color', 'brandColor');
    if (/^#[0-9a-f]{6}$/i.test(accent) && !v.accent) { v.accent = accent.toUpperCase(); changed = true; }
    return changed;
  }

  function editor(form, api) {
    loadCss();
    var c = form.c, field = form.form.querySelector('.mk-field[data-key="items"]');
    if (!field) return null;
    if (fromProfile(form)) api.refresh();
    field = form.form.querySelector('.mk-field[data-key="items"]');
    /* Help on every option the form draws. */
    form.form.querySelectorAll('.mk-field[data-key]').forEach(function (f) { if (!f.hasAttribute('data-le-help')) f.setAttribute('data-le-help', 'menu-' + f.getAttribute('data-key')); });
    var secs = toSections(form.values.items);
    var box = el('<div class="mkm" data-le-help="menu-editor"></div>');
    var bar = el('<div class="mkm-bar"></div>');
    var addSec = el('<button type="button" class="btn btn-sm" data-le-help="menu-add-section">' + c.ic('plus') + '<span>Add a section</span></button>');
    var pasteBtn = el('<button type="button" class="btn btn-sm" aria-expanded="false" data-le-help="menu-paste">' + c.ic('copy') + '<span>Paste rows</span></button>');
    var fileBtn = el('<label class="btn btn-sm mk-file" data-le-help="menu-import">' + c.ic('file') + '<span>CSV or Excel file</span><input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods,text/csv" hidden></label>');
    var count = el('<span class="mkm-count" aria-live="polite"></span>');
    [addSec, pasteBtn, fileBtn, count].forEach(function (n) { bar.appendChild(n); });
    var paste = el('<div class="mkm-paste" hidden><label class="mk-hint" for="mkm-paste-ta">Paste cells from a spreadsheet (with a header row such as Item, Price, Description, Section, Tags) or lines from a document. A line on its own is a section heading.</label>' +
      '<textarea id="mkm-paste-ta" class="sx-input" spellcheck="false" placeholder="Coffee&#10;Flat white&#9;3.40&#9;Double ristretto, steamed milk&#10;Cortado&#9;3.10"></textarea>' +
      '<div class="mkm-paste-row"><button type="button" class="btn btn-sm btn-ink mkm-append">Add to the menu</button><button type="button" class="btn btn-sm mkm-replace">Replace the menu</button><small class="mk-hint mkm-note" aria-live="polite"></small></div></div>');
    var list = el('<ol class="mkm-secs" aria-label="Menu sections"></ol>');
    var live = el('<span class="mkm-live" aria-live="assertive"></span>');
    [bar, paste, list, live].forEach(function (n) { box.appendChild(n); });
    var anchor = field.querySelector('.mk-table');
    if (anchor) anchor.style.display = 'none';
    field.insertBefore(box, anchor || field.querySelector('.mk-hint') || null);
    var lab = field.querySelector('label');
    if (lab) lab.setAttribute('for', 'mkm-first');

    var timer = 0;
    function commit(now) {
      var rows = toRows(secs);
      if (rows.length) form.values.items = rows; else delete form.values.items;
      var n = secs.reduce(function (a, s) { return a + s.items.length; }, 0);
      count.textContent = n + (n === 1 ? ' item' : ' items') + ' · ' + secs.filter(function (s) { return s.name; }).length + ' sections';
      clearTimeout(timer);
      timer = setTimeout(function () { api.schedule(); }, now ? 0 : 200);
    }
    function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }

    function input(cls, val, ph, max, label, on) {
      var i = el('<input class="sx-input ' + cls + '" type="text" autocomplete="off">');
      i.value = val || ''; i.placeholder = ph; i.maxLength = max; i.setAttribute('aria-label', label);
      i.addEventListener('input', function () { on(i.value); commit(); });
      return i;
    }
    function iconBtn(svg, label, help) { var b = el('<button type="button" class="mkm-iconbtn">' + svg + '</button>'); b.setAttribute('aria-label', label); if (help) b.setAttribute('data-le-help', help); return b; }
    function photoCount() { return (form.values.photos || []).length; }

    function itemNode(sec, it) {
      var li = el('<li class="mkm-item"></li>'), row = el('<div class="mkm-row"></div>');
      li._it = it;
      var h = el('<button type="button" class="mkm-handle">' + GRIP + '</button>');
      h.setAttribute('aria-label', 'Move ' + (it.name || 'item') + ' (drag, or Alt and the arrow keys)');
      var name = input('mkm-name', it.name, 'Item', 60, 'Item name', function (x) { it.name = x; h.setAttribute('aria-label', 'Move ' + (x || 'item')); });
      var pr = input('mkm-price', it.price, 'Price', 24, 'Price of ' + (it.name || 'item'), function (x) { it.price = x; });
      pr.inputMode = 'decimal';
      var more = iconBtn(MORE, 'More about ' + (it.name || 'this item') + ': description, marks, time, photo');
      more.setAttribute('aria-expanded', it.open ? 'true' : 'false');
      var del = iconBtn(DEL, 'Remove ' + (it.name || 'this item'));
      [h, name, pr, more, del].forEach(function (n) { row.appendChild(n); });
      li.appendChild(row);
      var det = el('<div class="mkm-more"' + (it.open ? '' : ' hidden') + '></div>');
      det.appendChild(input('mkm-desc', it.desc, 'Description', 160, 'Description of ' + (it.name || 'item'), function (x) { it.desc = x; }));
      var r2 = el('<div class="mkm-more-row"></div>');
      r2.appendChild(input('mkm-dur', it.dur, 'Time (45 min)', 16, 'Time for ' + (it.name || 'item'), function (x) { it.dur = x; }));
      var ph = el('<select class="sx-input mkm-photo"></select>');
      ph.setAttribute('aria-label', 'Photo for ' + (it.name || 'item'));
      var opts = [['', 'No photo']];
      for (var i = 1; i <= Math.max(photoCount(), /^\d+$/.test(it.photo || '') ? Number(it.photo) : 0); i++) opts.push([String(i), 'Dish photo ' + i]);
      if (it.photo && !/^\d+$/.test(it.photo)) opts.push([it.photo, it.photo]);
      opts.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; ph.appendChild(op); });
      ph.value = it.photo || '';
      ph.addEventListener('change', function () { it.photo = ph.value; commit(true); });
      r2.appendChild(ph);
      det.appendChild(r2);
      var chips = el('<div class="mkm-chips" role="group"></div>');
      chips.setAttribute('aria-label', 'Marks for ' + (it.name || 'item'));
      var on = M.menuTags(it.tags || '');
      CHIPS.forEach(function (cp) {
        var b = el('<button type="button" class="mkm-chip"></button>');
        b.textContent = cp[1]; b.setAttribute('aria-pressed', on.indexOf(cp[0]) >= 0 ? 'true' : 'false');
        b.onclick = function () {
          var cur = M.menuTags(it.tags || ''), k = cur.indexOf(cp[0]);
          if (k >= 0) cur.splice(k, 1); else cur.push(cp[0]);
          it.tags = cur.join(', ');
          chips.querySelectorAll('.mkm-chip').forEach(function (x, j) { x.setAttribute('aria-pressed', M.menuTags(it.tags).indexOf(CHIPS[j][0]) >= 0 ? 'true' : 'false'); });
          commit(true);
        };
        chips.appendChild(b);
      });
      det.appendChild(chips);
      li.appendChild(det);
      more.onclick = function () { it.open = !it.open; det.hidden = !it.open; more.setAttribute('aria-expanded', it.open ? 'true' : 'false'); };
      del.onclick = function () { sec.items.splice(sec.items.indexOf(it), 1); draw(); commit(true); say('Removed ' + (it.name || 'the item') + '.'); };
      dragHandle(h, li, 'item');
      return li;
    }
    function secNode(sec, si) {
      var li = el('<li class="mkm-sec"></li>'), head = el('<div class="mkm-sec-head"></div>');
      li._sec = sec;
      var h = el('<button type="button" class="mkm-handle">' + GRIP + '</button>');
      h.setAttribute('aria-label', 'Move the section ' + (sec.name || '') + ' (drag, or Alt and the arrow keys)');
      var nm = input('mkm-secname', sec.name, 'Section (Coffee, Starters, Hair…)', 40, 'Section name', function (x) { sec.name = x; });
      if (si === 0) nm.id = 'mkm-first';
      var del = iconBtn(DEL, 'Remove the section ' + (sec.name || '') + ' and its items');
      [h, nm, del].forEach(function (n) { head.appendChild(n); });
      li.appendChild(head);
      var ol = el('<ol class="mkm-items"></ol>');
      ol.setAttribute('aria-label', 'Items in ' + (sec.name || 'this section'));
      sec.items.forEach(function (it) { ol.appendChild(itemNode(sec, it)); });
      li.appendChild(ol);
      var add = el('<button type="button" class="btn btn-sm btn-ghost mkm-add">' + c.ic('plus') + '<span>Add an item</span></button>');
      add.onclick = function () {
        if (count0() >= 120) { say('That is the most items a menu holds.'); return; }
        var it = { name: '', price: '', desc: '', tags: '', dur: '', photo: '', open: false };
        sec.items.push(it); var n = itemNode(sec, it); ol.appendChild(n); n.querySelector('.mkm-name').focus(); commit();
      };
      li.appendChild(add);
      del.onclick = function () { secs.splice(secs.indexOf(sec), 1); draw(); commit(true); say('Removed the section ' + (sec.name || '') + '.'); };
      dragHandle(h, li, 'sec');
      return li;
    }
    function count0() { return secs.reduce(function (a, s) { return a + s.items.length; }, 0); }
    function draw() {
      list.innerHTML = '';
      secs.forEach(function (s, i) { list.appendChild(secNode(s, i)); });
      if (!secs.length) list.appendChild(el('<li class="mkm-empty">No items yet. Add a section, or paste your menu.</li>'));
    }
    /* After a drag, the order on screen is the order of the menu. */
    function readOrder() {
      secs = [].slice.call(list.querySelectorAll(':scope > .mkm-sec')).map(function (sl) {
        var s = sl._sec;
        s.items = [].slice.call(sl.querySelectorAll('.mkm-items > .mkm-item')).map(function (il) { return il._it; });
        return s;
      });
    }
    /* Drag with a pointer (mouse, pen or finger) on the handle; Alt+↑/↓ on the handle moves by one. */
    function dragHandle(h, li, kind) {
      h.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        e.preventDefault();
        try { h.setPointerCapture(e.pointerId); } catch (err) {}
        li.classList.add('mkm-drag'); document.body.classList.add('mkm-dragging');
        function move(ev) {
          var t = document.elementFromPoint(ev.clientX, ev.clientY);
          if (!t || li.contains(t)) return;
          if (kind === 'item') {
            var o = t.closest('.mkm-item'), lst = t.closest('.mkm-items') || (t.closest('.mkm-sec') && t.closest('.mkm-sec').querySelector('.mkm-items'));
            if (o && o !== li && list.contains(o)) { var r = o.getBoundingClientRect(); o.parentNode.insertBefore(li, ev.clientY < r.top + r.height / 2 ? o : o.nextSibling); }
            else if (lst && list.contains(lst) && !lst.contains(li)) lst.appendChild(li);
          } else {
            var sct = t.closest('.mkm-sec');
            if (sct && sct !== li && list.contains(sct)) { var r2 = sct.getBoundingClientRect(); list.insertBefore(li, ev.clientY < r2.top + r2.height / 2 ? sct : sct.nextSibling); }
          }
        }
        function up() {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          li.classList.remove('mkm-drag'); document.body.classList.remove('mkm-dragging');
          readOrder(); commit(true);
          h.focus({ preventScroll: true });
        }
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
      h.addEventListener('keydown', function (e) {
        if (!(e.altKey || e.metaKey) || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        var up = e.key === 'ArrowUp';
        if (kind === 'sec') {
          var i = secs.indexOf(li._sec), j = i + (up ? -1 : 1);
          if (j < 0 || j >= secs.length) return;
          secs.splice(j, 0, secs.splice(i, 1)[0]);
          say('Section ' + (li._sec.name || '') + ' moved to position ' + (j + 1) + ' of ' + secs.length + '.');
        } else {
          var it = li._it, s = secs.filter(function (x) { return x.items.indexOf(it) >= 0; })[0], si = secs.indexOf(s), k = s.items.indexOf(it);
          s.items.splice(k, 1);
          if (up && k > 0) s.items.splice(k - 1, 0, it);
          else if (!up && k < s.items.length) s.items.splice(k + 1, 0, it);
          else if (up && si > 0) secs[si - 1].items.push(it);
          else if (!up && si < secs.length - 1) secs[si + 1].items.unshift(it);
          else s.items.splice(k, 0, it);
          var ns = secs.filter(function (x) { return x.items.indexOf(it) >= 0; })[0];
          say((it.name || 'Item') + ' is now item ' + (ns.items.indexOf(it) + 1) + ' in ' + (ns.name || 'the menu') + '.');
        }
        draw(); commit(true);
        var nh = kind === 'sec' ? [].slice.call(list.querySelectorAll('.mkm-sec')).filter(function (n) { return n._sec === li._sec; })[0] : [].slice.call(list.querySelectorAll('.mkm-item')).filter(function (n) { return n._it === li._it; })[0];
        if (nh) nh.querySelector('.mkm-handle').focus();
      });
    }

    addSec.onclick = function () {
      var s = { name: '', items: [{ name: '', price: '', desc: '', tags: '', dur: '', photo: '', open: false }] };
      secs.push(s); draw(); commit();
      var last = list.querySelector('.mkm-sec:last-child .mkm-secname'); if (last) last.focus();
    };
    pasteBtn.onclick = function () { paste.hidden = !paste.hidden; pasteBtn.setAttribute('aria-expanded', paste.hidden ? 'false' : 'true'); if (!paste.hidden) paste.querySelector('textarea').focus(); };
    function bring(text, replace) {
      var note = paste.querySelector('.mkm-note'), r = M.menuImport(text);
      if (!r.rows.length) { note.textContent = 'No rows were found in that text.'; return; }
      var add = toSections(r.rows);
      if (replace) secs = add;
      else add.forEach(function (a) { var same = secs.filter(function (s) { return s.name === a.name; })[0]; if (same) same.items = same.items.concat(a.items); else secs.push(a); });
      var total = count0(), cut = Math.max(0, total - 120);
      while (count0() > 120) { var ls = secs[secs.length - 1]; ls.items.pop(); if (!ls.items.length) secs.pop(); }
      draw(); commit(true);
      var bits = [r.rows.length + (r.rows.length === 1 ? ' row' : ' rows') + ' read' + (r.header ? ' (columns matched by their headings)' : '')];
      if (r.sections) bits.push(r.sections + ' sections');
      if (r.shortened) bits.push(r.shortened + ' long cells shortened');
      if (r.dropped || cut) bits.push((r.dropped + cut) + ' left out (a menu holds 120 items)');
      note.textContent = bits.join(' · ');
      say(note.textContent);
    }
    paste.querySelector('.mkm-append').onclick = function () { bring(paste.querySelector('textarea').value, false); };
    paste.querySelector('.mkm-replace').onclick = function () { bring(paste.querySelector('textarea').value, true); };
    fileBtn.querySelector('input').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      paste.hidden = false; pasteBtn.setAttribute('aria-expanded', 'true');
      var note = paste.querySelector('.mkm-note'), ta = paste.querySelector('textarea');
      note.textContent = 'Reading ' + f.name + '…';
      var sheet = /\.(xlsx|xlsm|xls|ods)$/i.test(f.name);
      var job = !sheet ? f.text() : (LE.pdfBulk && LE.pdfBulk.parseTable ? Promise.resolve() : LE.lazy(root() + 'assets/js/le-pdf-bulk.js')).then(function () { return LE.pdfBulk.parseTable(f); }).then(function (t) {
        return [t.columns].concat(t.rows.map(function (r) { return t.columns.map(function (k) { return r[k] == null ? '' : String(r[k]); }); })).map(function (r) { return r.map(function (x) { return String(x).replace(/[\t\n\r]+/g, ' '); }).join('\t'); }).join('\n');
      });
      job.then(function (text) { ta.value = text; bring(text, !count0()); }).catch(function (err) { note.textContent = (err && err.message) || 'That file could not be read.'; });
    };
    draw();
    commit(true);
    return function () { clearTimeout(timer); box.remove(); };
  }

  M.menuEditor = editor;
  M.menuEditorRows = { toSections: toSections, toRows: toRows };
})();
