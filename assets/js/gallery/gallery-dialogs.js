/* JustEdit Gallery: dialogs (rename, bulk edit, move or copy, delete, albums, tags, view settings). docs/GALLERY.md
   Nothing here deletes or replaces a file without saying so in plain words first; bulk edits save copies by default. */
(function () {
  'use strict';
  var G = window.LEGallery;
  if (!G || G.dialogs) return;
  var U = G.util, esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return G.app; }
  function plural(n, one, many) { return n.toLocaleString() + ' ' + (n === 1 ? one : (many || one + 's')); }

  /* ---------- the dialog shell ---------- */
  var cur = null;
  function open(o) {
    var d = $('ga-dlg');
    if (d.open) close();
    d.className = 'ga-dlg' + (o.wide ? ' is-wide' : '') + (o.cls ? ' ' + o.cls : '');
    d.innerHTML =
      '<form method="dialog" class="ga-dlg-in" novalidate>' +
        '<div class="ga-dlg-grip" aria-hidden="true"></div>' +
        '<header class="ga-dlg-head"><h2 id="ga-dlg-title">' + esc(o.title) + '</h2>' +
          '<button type="button" class="ga-ib has-label" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg><span>Close</span></button></header>' +
        '<div class="ga-dlg-body"></div>' +
        '<footer class="ga-dlg-foot"></footer>' +
      '</form>';
    var body = d.querySelector('.ga-dlg-body');
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    cur = { o: o, back: document.activeElement };
    setActions(o.actions || [{ label: 'Close', close: true }]);
    d.querySelector('[data-close]').onclick = function () { if (!o.busy || !o.busy()) close(); };
    d.oncancel = function (e) { if (o.busy && o.busy()) { e.preventDefault(); return; } e.preventDefault(); close(); };
    d.querySelector('form').onsubmit = function (e) { e.preventDefault(); var p = d.querySelector('.ga-dlg-foot [data-primary]'); if (p && !p.disabled) p.click(); };
    /* Enter in a text or number field does the main action. A form with several fields and no submit button never
       submits by itself, and a danger action (Delete, Replace) still needs its button pressed. */
    d.querySelector('form').onkeydown = function (e) {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !e.target.matches('input[type="text"], input[type="number"], input[type="search"], input:not([type])')) return;
      var p = d.querySelector('.ga-dlg-foot [data-primary]');
      e.preventDefault();
      if (p && !p.disabled && !p.classList.contains('btn-danger')) p.click();
    };
    d.showModal();
    /* On a phone the dialog rises from the bottom edge: its grip and title drag it by the shared sheet rules
       (LE.motion.drive, le-motion.js): its own height, full for long content, pulled down it closes (not while it works). */
    if (window.LE && LE.motion && LE.motion.drive && window.matchMedia) {
      var mq = window.matchMedia('(max-width: 720px)');
      LE.motion.drive(d, {
        handle: function (t) { return !!(t.closest && t.closest('.ga-dlg-grip, .ga-dlg-head')); },
        on: function () { return mq.matches && d.open && !(o.busy && o.busy()); },
        close: function () { close(); }
      });
    }
    if (o.ready) o.ready(body, d);
    /* Dialogs that destroy something start on Cancel, so Enter or a stray tap does no harm. */
    var f = (o.focus === 'cancel' && d.querySelector('.ga-dlg-foot .btn:not([data-primary])')) ||
      body.querySelector('[autofocus]') || d.querySelector('.ga-dlg-foot [data-primary]') || d.querySelector('[data-close]');
    if (f) f.focus();
    return d;
  }
  function setActions(acts) {
    var foot = $('ga-dlg').querySelector('.ga-dlg-foot');
    foot.innerHTML = '';
    acts.forEach(function (a) {
      if (a.note) { var s = document.createElement('span'); s.className = 'ga-dlg-note'; s.textContent = a.note; foot.appendChild(s); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (a.primary ? ' btn-primary' : '') + (a.danger ? ' btn-danger' : '');
      if (a.primary || a.danger) b.setAttribute('data-primary', '');
      b.textContent = a.label;
      if (a.disabled) b.disabled = true;
      if (a.id) b.id = a.id;
      b.onclick = function () { if (a.close) close(); else if (a.fn) a.fn(b); };
      foot.appendChild(b);
    });
  }
  function close() {
    var d = $('ga-dlg');
    if (!d.open) return;
    var back = cur && cur.back;
    if (cur && cur.o.onClose) cur.o.onClose();
    cur = null;
    d.close(); d.innerHTML = '';
    if (back && back.focus && document.contains(back)) back.focus();
  }
  function body() { return $('ga-dlg').querySelector('.ga-dlg-body'); }
  function sel(q) { return body().querySelector(q); }

  /* Destination picker: every folder and its sub folders, as one list of radio rows. */
  function destList(name, current) {
    var app = A(), html = '';
    app.st.folders.forEach(function (f) {
      var ok = f.kind !== 'fs' || app.st.perms[f.id] === 'granted';
      var rows = [''].concat(G.index.dirs(f.id).filter(Boolean).sort());
      rows.forEach(function (d) {
        var v = f.id + '\n' + d;
        var depth = d ? d.split('/').length : 0;
        html += '<label class="ga-dest" style="--depth:' + depth + '"><input type="radio" name="' + name + '" value="' + esc(v) + '"' + (v === current ? ' checked' : '') + (ok ? '' : ' disabled') + '>' +
          '<span>' + esc(d ? d.split('/').pop() : f.name) + (!d && f.kind === 'stored' ? ' <small>in this browser</small>' : '') + (!ok && !d ? ' <small>allow access first</small>' : '') + '</span></label>';
      });
    });
    return '<div class="ga-dests" role="radiogroup">' + html + '</div>';
  }
  function readDest(name) {
    var r = body().querySelector('input[name="' + name + '"]:checked');
    if (!r) return null;
    var p = r.value.split('\n');
    return { folder: p[0], dir: p[1] || '' };
  }
  function progressBox() {
    return '<div class="ga-run" hidden><div class="ga-run-bar"><i></i></div><p class="ga-run-text" aria-live="polite"></p><ul class="ga-run-errs"></ul></div>';
  }
  function runProgress(done, total, text) {
    var r = sel('.ga-run'); if (!r) return;
    if (r.hidden) { r.hidden = false; if (r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); }
    r.querySelector('i').style.transform = 'scaleX(' + (total ? Math.max(0.02, done / total) : 0.02) + ')';
    r.querySelector('.ga-run-text').textContent = text;
  }
  function runErrors(list) {
    var ul = sel('.ga-run-errs'); if (!ul) return;
    ul.innerHTML = list.slice(0, 50).map(function (e) { return '<li><b>' + esc(e.name) + '</b> ' + esc(e.error) + '</li>'; }).join('') + (list.length > 50 ? '<li>and ' + (list.length - 50) + ' more</li>' : '');
  }
  function errText(e) {
    if (!e) return 'Something went wrong.';
    if (e.code === 'exists') return 'A file with that name is already there.';
    if (e.code === 'denied') return 'The browser has not allowed access to this folder.';
    if (e.code === 'gone') return 'The file is no longer there.';
    if (e.code === 'invalid') return 'That is not a name a file can have.';
    if (e.code === 'readonly') return 'This folder cannot be changed.';
    return e.message || String(e);
  }
  function nameOf(key) { var it = G.index.get(key); return it ? it.name : U.splitKey(key).path.split('/').pop(); }

  /* ---------- Rename ---------- */
  function namesIn(folder, dir) {
    var s = new Set();
    G.index.byFolder(folder).forEach(function (it) { if (it.dir === dir) s.add(it.name.toLowerCase()); });
    return s;
  }
  function rename(items) {
    var one = items.length === 1;
    var it0 = items[0];
    var presets = G.rename.PRESETS.map(function (p) { return '<button type="button" class="ga-chip" aria-pressed="false" data-pattern="' + esc(p.pattern) + '">' + esc(p.label) + '</button>'; }).join('');
    var tokens = [['{name}', 'Name'], ['{n}', 'Number'], ['{date}', 'Date taken'], ['{time}', 'Time'], ['{folder}', 'Folder'], ['{camera}', 'Camera']]
      .map(function (t) { return '<button type="button" class="ga-token" data-token="' + t[0] + '" title="Adds ' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('');
    var running = false;
    var rows = []; /* set by preview(), which open() runs through ready() */
    open({
      title: one ? 'Rename photo' : 'Rename ' + plural(items.length, 'photo'), wide: !one,
      busy: function () { return running; },
      body: one
        ? '<label class="ga-field"><span>New name</span><input id="ga-rn-one" type="text" value="' + esc(it0.name) + '" autocomplete="off" spellcheck="false" autofocus></label><p class="ga-field-err" id="ga-rn-err" aria-live="polite"></p>' + progressBox()
        : '<div class="ga-chips ga-rn-presets" role="group" aria-label="Start from">' + presets + '</div>' +
          '<label class="ga-field"><span>New names</span><input id="ga-rn-pat" type="text" value="{date}_{n}" autocomplete="off" spellcheck="false" autofocus></label>' +
          '<div class="ga-tokens" role="group" aria-label="Add to the pattern">' + tokens + '</div>' +
          '<div class="ga-row">' +
            '<label class="ga-field ga-field-sm"><span>Start at</span><input id="ga-rn-start" type="number" value="1" min="0" inputmode="numeric"></label>' +
            '<label class="ga-field ga-field-sm"><span>Letters</span><select id="ga-rn-case"><option value="keep">As typed</option><option value="lower">lower case</option><option value="upper">UPPER CASE</option></select></label>' +
            '<label class="ga-field ga-field-sm"><span>Order</span><select id="ga-rn-order"><option value="shown">As shown</option><option value="taken">Date taken</option><option value="name">Current name</option></select></label>' +
          '</div>' +
          '<details class="ga-more"><summary>Find and replace</summary><div class="ga-row">' +
            '<label class="ga-field"><span>Find</span><input id="ga-rn-find" type="text" autocomplete="off" spellcheck="false"></label>' +
            '<label class="ga-field"><span>Replace with</span><input id="ga-rn-repl" type="text" autocomplete="off" spellcheck="false"></label></div></details>' +
          '<p class="ga-help">Words in braces are filled in for each photo: {date} is the day it was taken, {n} counts up (write {n:3} for 001, 002). Everything else is kept as you type it, and the .jpg or .png ending stays the same.</p>' +
          '<div class="ga-preview" id="ga-rn-prev" aria-live="polite"></div>' + progressBox(),
      actions: [{ label: 'Cancel', close: true }, { label: one ? 'Rename' : 'Rename ' + plural(items.length, 'photo'), primary: true, id: 'ga-rn-go', fn: go }],
      ready: function (b) {
        if (one) {
          var inp = sel('#ga-rn-one');
          var dot = it0.name.lastIndexOf('.');
          inp.setSelectionRange(0, dot > 0 ? dot : it0.name.length);
          inp.addEventListener('input', checkOne);
          return;
        }
        b.addEventListener('input', preview);
        b.addEventListener('change', preview);
        b.addEventListener('click', function (e) {
          var p = e.target.closest('[data-pattern]'), t = e.target.closest('[data-token]');
          var pat = sel('#ga-rn-pat');
          if (p) { pat.value = p.getAttribute('data-pattern'); pat.focus(); if (/Holiday/.test(pat.value)) pat.setSelectionRange(0, 7); preview(); }
          if (t) {
            var tok = t.getAttribute('data-token'), s = pat.selectionStart == null ? pat.value.length : pat.selectionStart, en = pat.selectionEnd == null ? s : pat.selectionEnd;
            pat.value = pat.value.slice(0, s) + tok + pat.value.slice(en);
            pat.focus(); pat.setSelectionRange(s + tok.length, s + tok.length);
            preview();
          }
        });
        preview();
      }
    });
    function checkOne() {
      var v = sel('#ga-rn-one').value.trim(), err = '';
      if (!U.validName(v)) err = 'That is not a name a file can have.';
      else if (v.toLowerCase() !== it0.name.toLowerCase() && namesIn(it0.folder, it0.dir).has(v.toLowerCase())) err = 'A file with that name is already in this folder.';
      sel('#ga-rn-err').textContent = err;
      $('ga-rn-go').disabled = !!err || v === it0.name;
      return !err;
    }
    function ordered() {
      var o = sel('#ga-rn-order').value;
      if (o === 'shown') return items;
      return G.query.sort(items.slice(), o, 'asc');
    }
    function preview() {
      var list = ordered();
      rows = G.rename.preview(list, sel('#ga-rn-pat').value, {
        start: +sel('#ga-rn-start').value || 0, case: sel('#ga-rn-case').value,
        find: sel('#ga-rn-find').value, replace: sel('#ga-rn-repl').value
      }, namesIn);
      var patNow = sel('#ga-rn-pat').value;
      [].forEach.call(body().querySelectorAll('[data-pattern]'), function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-pattern') === patNow ? 'true' : 'false'); });
      var bad = rows.filter(function (r) { return r.error; }).length;
      var change = rows.filter(function (r) { return !r.error && !r.same; }).length;
      var shown = rows.slice(0, 120);
      sel('#ga-rn-prev').innerHTML =
        '<p class="ga-preview-sum">' + (change ? plural(change, 'photo') + ' will be renamed.' : 'No names change yet.') + (bad ? ' <b>' + plural(bad, 'photo') + ' skipped:</b> see below.' : '') + '</p>' +
        '<ol>' + shown.map(function (r) {
          return '<li' + (r.error ? ' class="is-bad"' : '') + '><span class="ga-pv-from">' + esc(r.from) + '</span><span class="ga-pv-arrow" aria-hidden="true">→</span><span class="ga-pv-to">' + esc(r.to) + '</span>' + (r.error ? '<em>' + esc(r.error) + '</em>' : '') + '</li>';
        }).join('') + '</ol>' + (rows.length > shown.length ? '<p class="ga-help">and ' + (rows.length - shown.length).toLocaleString() + ' more</p>' : '');
      $('ga-rn-go').disabled = !change;
      $('ga-rn-go').textContent = change ? 'Rename ' + plural(change, 'photo') : 'Rename';
    }
    function go() {
      var list;
      if (one) { if (!checkOne()) return; list = [{ key: it0.key, name: sel('#ga-rn-one').value.trim() }]; }
      else list = rows.filter(function (r) { return !r.error && !r.same; }).map(function (r) { return { key: r.key, name: r.to }; });
      if (!list.length) return;
      var undo = list.map(function (r) { return { from: r.key, name: nameOf(r.key) }; });
      running = true;
      $('ga-rn-go').disabled = true;
      body().classList.add('is-running');
      runProgress(0, list.length, 'Renaming…');
      G.files.renameMany(list, { onProgress: function (p) { runProgress(p.done, p.total || list.length, 'Renamed ' + p.done + ' of ' + (p.total || list.length)); } }).then(function (res) {
        running = false;
        var ok = res.filter(function (r) { return r.ok; });
        var bad = res.filter(function (r) { return !r.ok; });
        if (!bad.length) {
          close();
          /* The renamed photos stay selected (under their new keys) so the next step, an edit or a move, needs no re-picking.
             The grid redraws on the next frame; select after it. */
          var moved = {}; ok.forEach(function (r) { if (r.item) moved[r.key] = r.item.key; });
          var newKeys = items.map(function (it) { return moved[it.key] || it.key; });
          var g0 = A().grid, picks0 = g0 && g0.selection.picks;
          if (!one && newKeys.length) (function reselect(tries) {
            /* The index hears about the new names a moment later (events are batched), then the grid redraws on a frame.
               Someone who picks other photos in the meantime keeps their pick. */
            var g = A().grid, inGrid = {};
            if (g && g === g0 && g.selection.picks !== picks0) return;
            if (g) g.items().forEach(function (it) { inGrid[it.key] = 1; });
            if (!g || !newKeys.every(function (k) { return inGrid[k]; })) { if (tries < 60) setTimeout(function () { reselect(tries + 1); }, 50); return; }
            g.selection.set(newKeys);
          })(0);
          /* Undo renames back to the old names, by the new keys. */
          var back = ok.map(function (r) { var u = undo.filter(function (x) { return x.from === r.key; })[0]; return u && r.item ? { key: r.item.key, name: u.name } : null; }).filter(Boolean);
          A().toast('Renamed ' + plural(ok.length, 'photo') + '.', { action: back.length ? { label: 'Undo', fn: function () { G.files.renameMany(back).then(function () { A().toast('Names put back.'); }); } } : null });
          return;
        }
        runProgress(res.length, res.length, 'Renamed ' + ok.length + '. ' + plural(bad.length, 'photo') + ' could not be renamed:');
        runErrors(bad.map(function (r) { return { name: nameOf(r.key), error: errText(r.error) }; }));
        setActions([{ label: 'Done', primary: true, close: true }]);
      }, function (e) { running = false; runProgress(0, 1, errText(e)); setActions([{ label: 'Close', close: true }]); });
    }
  }

  /* ---------- Bulk edit ---------- */
  function loadBulk() {
    if (G.bulk) return Promise.resolve(G.bulk);
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = (document.documentElement.getAttribute('data-root') || '../') + 'assets/js/gallery/gallery-bulk.js';
      s.onload = function () { G.bulk ? res(G.bulk) : rej(new Error('The bulk editor did not start.')); };
      s.onerror = function () { s.remove(); rej(new Error('The bulk editor could not load. Check the connection and try again.')); };
      document.body.appendChild(s);
    });
  }
  var lastBulk = (function () { try { return JSON.parse(localStorage.getItem('le-gallery-bulk')) || {}; } catch (e) { return {}; } })();
  function opRow(id, label, sub, inner, on) {
    return '<section class="ga-op' + (on ? ' is-on' : '') + '" data-op="' + id + '">' +
      '<label class="ga-op-head"><input type="checkbox" data-op-on="' + id + '"' + (on ? ' checked' : '') + '><span class="ga-op-l">' + esc(label) + '</span><small>' + esc(sub) + '</small></label>' +
      '<div class="ga-op-body">' + inner + '</div></section>';
  }
  function bulk(items) {
    var L = lastBulk;
    var anyStored = items.some(function (it) { var f = A().folderById(it.folder); return f && f.kind === 'stored'; });
    var looks = '<option value="">Loading looks…</option>';
    var job = null, running = false;
    var bodyHtml =
      '<p class="ga-help">' + plural(items.length, 'photo') + ' selected. Pick what to change; it runs in this order.</p>' +
      '<div class="ga-ops">' +
      opRow('resize', 'Resize', 'Make them smaller or exactly a size',
        '<div class="ga-row"><label class="ga-field ga-field-sm"><span>Longest side</span><input type="number" min="16" max="16000" id="ga-b-edge" value="' + (L.edge || 2048) + '" inputmode="numeric"></label><span class="ga-unit">px</span>' +
        '<label class="ga-check"><input type="checkbox" id="ga-b-noup" checked><span>Never make a photo bigger</span></label></div>' +
        '<div class="ga-chips" role="group" aria-label="Common sizes"><button type="button" class="ga-chip" data-edge="1080">1080</button><button type="button" class="ga-chip" data-edge="1600">1600</button><button type="button" class="ga-chip" data-edge="2048">2048</button><button type="button" class="ga-chip" data-edge="3840">4K</button></div>', !!L.resize) +
      opRow('rotate', 'Rotate or flip', 'Turn them the right way up',
        '<div class="ga-seg" role="radiogroup" aria-label="Rotate">' + [['90', 'Right'], ['270', 'Left'], ['180', 'Upside down']].map(function (r, i) { return '<label><input type="radio" name="ga-b-rot" value="' + r[0] + '"' + (i === 0 ? ' checked' : '') + '><span>' + r[1] + '</span></label>'; }).join('') + '</div>' +
        '<div class="ga-seg" role="radiogroup" aria-label="Flip">' + [['', 'No flip'], ['h', 'Mirror'], ['v', 'Flip upside down']].map(function (r, i) { return '<label><input type="radio" name="ga-b-flip" value="' + r[0] + '"' + (i === 0 ? ' checked' : '') + '><span>' + r[1] + '</span></label>'; }).join('') + '</div>', false) +
      opRow('look', 'Add a photo look', 'Warm, film, black and white and more',
        '<label class="ga-field"><span>Look</span><select id="ga-b-look">' + looks + '</select></label>', !!L.look) +
      opRow('watermark', 'Add a watermark', 'Your name or shop on every photo',
        '<label class="ga-field"><span>Text</span><input type="text" id="ga-b-wm" value="' + esc(L.wm || '') + '" placeholder="© Your name" autocomplete="off"></label>' +
        '<div class="ga-row"><label class="ga-field ga-field-sm"><span>Where</span><select id="ga-b-wmpos"><option value="br">Bottom right</option><option value="bl">Bottom left</option><option value="tr">Top right</option><option value="tl">Top left</option><option value="c">Middle</option><option value="tile">All over</option></select></label>' +
        '<label class="ga-field ga-field-sm"><span>Strength</span><input type="range" id="ga-b-wmop" min="15" max="100" value="60"></label></div>', !!L.watermark) +
      opRow('cutout', 'Remove the background', 'Saved as PNG with a clear background',
        '<p class="ga-help">Uses the background remover on this device. The first time it downloads about 16 MB once (a small model and the AI engine) and keeps it for next time.</p>', false) +
      opRow('convert', 'Change the format', 'JPG, PNG, WebP or AVIF',
        '<div class="ga-seg" role="radiogroup" aria-label="Format">' + [['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP'], ['image/avif', 'AVIF']].map(function (r) { return '<label><input type="radio" name="ga-b-type" value="' + r[0] + '"' + ((L.type || 'image/jpeg') === r[0] ? ' checked' : '') + '><span>' + r[1] + '</span></label>'; }).join('') + '</div>', !!L.convert) +
      opRow('compress', 'Make the files smaller', 'Pick a quality or a size each file stays under',
        '<div class="ga-seg" role="radiogroup" aria-label="How"><label><input type="radio" name="ga-b-cmode" value="q" checked><span>Quality</span></label><label><input type="radio" name="ga-b-cmode" value="kb"><span>Under a size</span></label></div>' +
        '<div class="ga-row"><label class="ga-field ga-field-sm" data-cm="q"><span>Quality</span><input type="range" id="ga-b-q" min="40" max="95" value="' + (L.q || 80) + '"></label><output id="ga-b-qv" class="ga-unit">' + (L.q || 80) + '%</output>' +
        '<label class="ga-field ga-field-sm" data-cm="kb" hidden><span>Each file under</span><input type="number" id="ga-b-kb" min="10" max="50000" value="' + (L.kb || 500) + '" inputmode="numeric"></label><span class="ga-unit" data-cm="kb" hidden>KB</span></div>', !!L.compress) +
      opRow('strip', 'Remove hidden details', 'Location, camera and date are taken out of the copies',
        '<p class="ga-help">Useful before you share photos. The originals keep theirs.</p>', !!L.strip) +
      '</div>' +
      '<fieldset class="ga-out"><legend>Save</legend>' +
        '<label class="ga-radio"><input type="radio" name="ga-b-out" value="copies" checked><span><b>Save as copies</b><small>Next to each photo, named like “photo-edited.jpg”. The originals do not change.</small></span></label>' +
        '<div class="ga-out-extra" data-out="copies"><label class="ga-field ga-field-sm"><span>Add to the name</span><input type="text" id="ga-b-suffix" value="' + esc(L.suffix || '-edited') + '" autocomplete="off" spellcheck="false"></label></div>' +
        '<label class="ga-radio"><input type="radio" name="ga-b-out" value="folder"><span><b>Save into a folder</b><small>Pick one of your folders. Nothing is replaced.</small></span></label>' +
        '<div class="ga-out-extra" data-out="folder" hidden>' + destList('ga-b-dest', '') + '</div>' +
        '<label class="ga-radio"><input type="radio" name="ga-b-out" value="download"><span><b>Download</b><small>' + (items.length > 1 ? 'One ZIP file with every edited photo.' : 'The edited photo.') + '</small></span></label>' +
        '<label class="ga-radio is-danger"><input type="radio" name="ga-b-out" value="replace"><span><b>Replace the originals</b><small>The edited photos are saved over the originals. This cannot be undone.</small></span></label>' +
        '<div class="ga-out-extra ga-warn" data-out="replace" hidden><label class="ga-check"><input type="checkbox" id="ga-b-sure"><span>I understand the original photos will be changed for good.</span></label></div>' +
      '</fieldset>' +
      (anyStored ? '<p class="ga-help">Photos kept in this browser get their copies in the same place. Download them to keep them anywhere else.</p>' : '') +
      progressBox();
    open({
      title: 'Edit ' + plural(items.length, 'photo'), wide: true, cls: 'ga-bulk',
      busy: function () { return running; },
      body: bodyHtml,
      actions: [{ label: 'Cancel', close: true }, { label: 'Start', primary: true, id: 'ga-b-go', fn: go }],
      ready: function (b) {
        b.addEventListener('change', sync);
        b.addEventListener('input', function (e) { if (e.target.id === 'ga-b-q') sel('#ga-b-qv').textContent = e.target.value + '%'; sync(); });
        b.addEventListener('click', function (e) { var c = e.target.closest('[data-edge]'); if (c) { sel('#ga-b-edge').value = c.getAttribute('data-edge'); sel('[data-op-on="resize"]').checked = true; sync(); } });
        b.addEventListener('focusin', function (e) { var s = e.target.closest('.ga-op'); if (s && !e.target.matches('[data-op-on]') && !s.classList.contains('is-on')) { s.querySelector('[data-op-on]').checked = true; sync(); } });
        sync();
        loadBulk().then(function (B) {
          return B.loadLooks ? B.loadLooks().catch(function () { return B.LOOKS(); }) : B.LOOKS();
        }).then(function (list) {
          list = list || [];
          var lk = sel('#ga-b-look'); if (!lk) return;
          var groups = {};
          list.forEach(function (l) { (groups[l.group || 'Looks'] = groups[l.group || 'Looks'] || []).push(l); });
          lk.innerHTML = Object.keys(groups).map(function (g) { return '<optgroup label="' + esc(g) + '">' + groups[g].map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === L.look ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join('') + '</optgroup>'; }).join('') || '<option value="">No looks available</option>';
          sync();
        }, function (e) { var lk = sel('#ga-b-look'); if (lk) lk.innerHTML = '<option value="">' + esc(e.message) + '</option>'; });
      }
    });
    function on(id) { var c = sel('[data-op-on="' + id + '"]'); return c && c.checked; }
    function radio(name) { var r = sel('input[name="' + name + '"]:checked'); return r ? r.value : ''; }
    function spec() {
      var ops = [];
      if (on('resize')) ops.push({ op: 'resize', w: +sel('#ga-b-edge').value || 2048, h: +sel('#ga-b-edge').value || 2048, fit: 'inside', noUpscale: sel('#ga-b-noup').checked });
      if (on('rotate')) ops.push({ op: 'rotate', deg: +radio('ga-b-rot') || 0, flip: radio('ga-b-flip') });
      if (on('look') && sel('#ga-b-look').value) ops.push({ op: 'look', id: sel('#ga-b-look').value });
      if (on('watermark') && sel('#ga-b-wm').value.trim()) ops.push({ op: 'watermark', text: sel('#ga-b-wm').value.trim(), pos: sel('#ga-b-wmpos').value, size: 0.04, opacity: (+sel('#ga-b-wmop').value || 60) / 100 });
      if (on('cutout')) ops.push({ op: 'cutout' });
      if (on('convert')) ops.push({ op: 'convert', type: radio('ga-b-type') });
      if (on('compress')) ops.push(radio('ga-b-cmode') === 'kb' ? { op: 'compress', targetKB: +sel('#ga-b-kb').value || 500 } : { op: 'compress', quality: (+sel('#ga-b-q').value || 80) / 100 });
      if (on('strip')) ops.push({ op: 'strip' });
      var mode = radio('ga-b-out');
      var out = { mode: mode, suffix: (sel('#ga-b-suffix').value || '-edited').replace(/[\\/:*?"<>|]/g, '') };
      if (mode === 'folder') { var d = readDest('ga-b-dest'); if (d) { out.folder = d.folder; out.dir = d.dir; } }
      return { keys: items.map(function (it) { return it.key; }), ops: ops, output: out, confirmed: mode === 'replace' && sel('#ga-b-sure').checked };
    }
    function sync() {
      [].forEach.call(body().querySelectorAll('.ga-op'), function (s) { s.classList.toggle('is-on', s.querySelector('[data-op-on]').checked); });
      var cm = radio('ga-b-cmode');
      [].forEach.call(body().querySelectorAll('[data-cm]'), function (el) { el.hidden = el.getAttribute('data-cm') !== cm; });
      var mode = radio('ga-b-out');
      [].forEach.call(body().querySelectorAll('[data-out]'), function (el) { el.hidden = el.getAttribute('data-out') !== mode; });
      var s = spec(), go = $('ga-b-go'); if (!go) return;
      var problem = !s.ops.length ? 'Pick at least one change.' : (mode === 'folder' && !s.output.folder) ? 'Pick a folder to save into.' : (mode === 'replace' && !s.confirmed) ? 'Tick the box to replace the originals.' : '';
      go.disabled = !!problem;
      go.title = problem;
      /* Say why the button waits, next to it: a tooltip never shows on a phone. */
      var why = $('ga-b-why');
      if (!why) { why = document.createElement('span'); why.id = 'ga-b-why'; why.className = 'ga-dlg-note'; why.setAttribute('aria-live', 'polite'); go.parentNode.insertBefore(why, go.parentNode.firstChild); }
      why.textContent = problem;
      go.textContent = mode === 'replace' ? 'Replace ' + plural(items.length, 'photo') : mode === 'download' ? 'Edit and download' : 'Edit ' + plural(items.length, 'photo');
      go.className = 'btn ' + (mode === 'replace' ? 'btn-danger' : 'btn-primary');
    }
    function go() {
      var s = spec();
      specAt = s;
      lastBulk = { resize: on('resize'), edge: +sel('#ga-b-edge').value, look: on('look') ? sel('#ga-b-look').value : '', watermark: on('watermark'), wm: sel('#ga-b-wm').value,
        convert: on('convert'), type: radio('ga-b-type'), compress: on('compress'), q: +sel('#ga-b-q').value, kb: +sel('#ga-b-kb').value, strip: on('strip'), suffix: s.output.suffix };
      try { localStorage.setItem('le-gallery-bulk', JSON.stringify(lastBulk)); } catch (e) {}
      running = true;
      body().classList.add('is-running');
      runProgress(0, items.length, 'Starting…');
      loadBulk().then(function (B) {
        job = B.run(s, { onProgress: onProgress });
        controls();
        return job.promise;
      }).then(finish, function (e) { running = false; body().classList.remove('is-running'); runProgress(0, 1, errText(e)); setActions([{ label: 'Close', close: true }]); });
    }
    var fails = [];
    function onProgress(p) {
      if (p.ok === false && p.key) { fails.push({ name: nameOf(p.key), error: errText(p.error) }); runErrors(fails); }
      runProgress(p.done, p.total, (job && job.state === 'paused' ? 'Paused at ' : 'Edited ') + p.done.toLocaleString() + ' of ' + p.total.toLocaleString() + (p.key && p.done < p.total ? '' : ''));
    }
    function controls() {
      setActions([
        { label: 'Stop', fn: function () { if (job) { job.cancel(); runProgress(0, 0, 'Stopping after this photo…'); } } },
        { label: 'Pause', id: 'ga-b-pause', fn: function (b) { if (!job) return; if (job.state === 'paused') { job.resume(); b.textContent = 'Pause'; } else { job.pause(); b.textContent = 'Carry on'; } } }
      ]);
    }
    function finish(r) {
      running = false;
      r = r || {};
      var made = (r.outputs || []).length, failed = (r.failed || []).length;
      var msg = r.status === 'cancelled' ? 'Stopped. ' : '';
      if (s0().output.mode === 'download' && r.blob) { A().saveBlob(r.blob, r.name || 'Edited photos.zip'); msg += 'Saved ' + plural(r.done || made, 'photo') + ' to Downloads.'; }
      else if (s0().output.mode === 'replace') msg += 'Replaced ' + plural(r.done || made, 'photo') + '.';
      else msg += 'Saved ' + plural(made, 'new photo') + (s0().output.mode === 'copies' ? ' next to the originals.' : '.');
      if (failed) msg += ' ' + plural(failed, 'photo') + ' could not be edited.';
      (r.notices || []).forEach(function (n) { msg += ' ' + (n.text || n.message || n); });
      runProgress(1, 1, msg);
      var box = sel('.ga-run'); if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest' });
      if (r.failed && r.failed.length && !fails.length) runErrors(r.failed.map(function (f) { return { name: nameOf(f.key), error: errText(f.error) }; }));
      var acts = [{ label: 'Done', primary: true, close: true }];
      if (made && s0().output.mode !== 'download' && s0().output.mode !== 'replace') acts.unshift({ label: 'Show the new photos', fn: function () { close(); showKeys(r.outputs); } });
      setActions(acts);
    }
    var specAt = null;
    function s0() { if (!specAt) specAt = spec(); return specAt; }
  }
  function showKeys(keys) {
    var app = A();
    var it = G.index.get(keys[0]);
    if (it) app.setSource({ kind: 'folder', id: it.folder, dir: it.dir });
    setTimeout(function () { if (app.grid) { app.grid.selection.set(keys.filter(function (k) { return G.index.get(k); })); app.grid.scrollTo(keys[0]); } }, 120);
  }
  function resumeNotice() {
    loadBulk().then(function (B) { return B.pending(); }).then(function (jobs) {
      jobs = (jobs || []).filter(function (j) { return j.resumable !== false; });
      if (!jobs.length) return;
      var j = jobs[0];
      var done = (j.done || []).length, total = (j.spec && j.spec.keys || []).length;
      var n = $('ga-notice');
      n.hidden = false;
      n.innerHTML = '<span>A bulk edit stopped part way: ' + done + ' of ' + total + ' photos done.</span>' +
        '<button type="button" class="btn btn-sm btn-primary" data-j="go">Carry on</button><button type="button" class="btn btn-sm" data-j="drop">Forget it</button>';
      n.onclick = function (e) {
        var b = e.target.closest('[data-j]'); if (!b) return;
        n.hidden = true;
        if (b.getAttribute('data-j') === 'drop') { G.bulk.discard(j.id); return; }
        A().progress('Carrying on with the bulk edit', done / total);
        var job = G.bulk.resume(j.id, { onProgress: function (p) { A().progress('Bulk edit: ' + p.done + ' of ' + p.total, p.done / p.total); } });
        (job && job.promise ? job.promise : Promise.resolve(job)).then(function (r) { A().progress(null); A().toast('Bulk edit finished: ' + plural((r && r.outputs || []).length, 'new photo') + '.'); }, function (e) { A().progress(null); A().toast(errText(e)); });
      };
    }).catch(function () {});
  }

  /* ---------- Move or copy ---------- */
  function move(items) {
    var running = false;
    var cur = items[0].folder + '\n' + items[0].dir;
    open({
      title: (items.length === 1 ? 'Move or copy “' + items[0].name + '”' : 'Move or copy ' + plural(items.length, 'photo')), wide: false,
      busy: function () { return running; },
      body: '<div class="ga-seg" role="radiogroup" aria-label="Move or copy"><label><input type="radio" name="ga-m-how" value="copy" checked><span>Copy</span></label><label><input type="radio" name="ga-m-how" value="move"><span>Move</span></label></div>' +
        '<p class="ga-help" id="ga-m-help">Copies go to the folder you pick. The photos stay where they are too.</p>' +
        '<h3 class="ga-sub-h">To</h3>' + destList('ga-m-dest', '') +
        '<details class="ga-more"><summary>New folder inside the one you picked</summary><div class="ga-row"><label class="ga-field"><span>Name</span><input type="text" id="ga-m-new" autocomplete="off" spellcheck="false"></label></div></details>' +
        '<div class="ga-seg" role="radiogroup" aria-label="If a name is taken"><label><input type="radio" name="ga-m-conf" value="keep-both" checked><span>Keep both</span></label><label><input type="radio" name="ga-m-conf" value="skip"><span>Skip it</span></label></div>' +
        '<p class="ga-help">If a file with the same name is already there, “Keep both” adds a number to the new one. Nothing is replaced.</p>' + progressBox(),
      actions: [{ label: 'Cancel', close: true }, { label: 'Copy', primary: true, id: 'ga-m-go', fn: go }],
      ready: function (b) {
        b.addEventListener('change', upd);
        b.addEventListener('input', upd);
        upd();
      }
    });
    function how() { return sel('input[name="ga-m-how"]:checked').value; }
    function upd() {
      var d = readDest('ga-m-dest');
      var same = d && (d.folder + '\n' + d.dir) === cur && items.every(function (it) { return it.folder + '\n' + it.dir === cur; }) && !sel('#ga-m-new').value.trim();
      sel('#ga-m-help').textContent = how() === 'move' ? 'The photos leave their folder and go to the one you pick. Their tags and albums go with them.' : 'Copies go to the folder you pick. The photos stay where they are too.';
      var go = $('ga-m-go');
      go.textContent = (how() === 'move' ? 'Move ' : 'Copy ') + plural(items.length, 'photo');
      go.disabled = !d || (same && how() === 'move');
      go.title = !d ? 'Pick where they go.' : '';
    }
    function go() {
      var d = readDest('ga-m-dest'); if (!d) return;
      var nf = sel('#ga-m-new').value.trim();
      running = true;
      body().classList.add('is-running');
      runProgress(0, items.length, 'Starting…');
      var p = nf ? (U.validName(nf) ? G.files.mkdir(d.folder, d.dir, nf) : Promise.reject(Object.assign(new Error('That is not a name a folder can have.'), { code: 'invalid' }))) : Promise.resolve(d.dir);
      var isMove = how() === 'move';
      p.then(function (dir) {
        return G.files.transfer(items.map(function (it) { return it.key; }), { folder: d.folder, dir: dir }, { copy: !isMove, conflict: sel('input[name="ga-m-conf"]:checked').value,
          onProgress: function (q) { runProgress(q.done, q.total || items.length, (isMove ? 'Moved ' : 'Copied ') + q.done + ' of ' + (q.total || items.length)); } });
      }).then(function (res) {
        running = false;
        res = res || [];
        var ok = res.filter(function (r) { return r.ok; }), skipped = res.filter(function (r) { return r.skipped; }), bad = res.filter(function (r) { return !r.ok && !r.skipped; });
        if (!bad.length) { close(); A().toast((isMove ? 'Moved ' : 'Copied ') + plural(ok.length, 'photo') + '.' + (skipped.length ? ' ' + plural(skipped.length, 'photo') + ' skipped: the name was taken.' : '')); return; }
        runProgress(1, 1, (isMove ? 'Moved ' : 'Copied ') + ok.length + '. ' + plural(bad.length, 'photo') + ' did not go:');
        runErrors(bad.map(function (r) { return { name: nameOf(r.key), error: errText(r.error) }; }));
        setActions([{ label: 'Done', primary: true, close: true }]);
      }, function (e) { running = false; runProgress(0, 1, errText(e)); setActions([{ label: 'Close', close: true }]); });
    }
  }

  /* ---------- Delete ---------- */
  function remove(items) {
    var stored = items.filter(function (it) { var f = A().folderById(it.folder); return f && f.kind === 'stored'; }).length;
    var onDisk = items.length - stored;
    var names = items.slice(0, 6).map(function (it) { return '<li>' + esc(it.name) + '</li>'; }).join('') + (items.length > 6 ? '<li>and ' + (items.length - 6).toLocaleString() + ' more</li>' : '');
    var running = false;
    open({
      title: 'Delete ' + plural(items.length, 'photo') + '?', cls: 'ga-danger',
      busy: function () { return running; },
      body: '<ul class="ga-names">' + names + '</ul>' +
        (onDisk ? '<p><b>' + plural(onDisk, 'photo') + ' will be deleted from the folder on this device.</b> A browser cannot put files in the Recycle Bin or the Trash, so this cannot be undone.</p>' : '') +
        (stored ? '<p>' + plural(stored, 'photo') + ' kept in this browser will be removed from its storage.</p>' : '') +
        '<p class="ga-help">To keep a copy first, choose Cancel, then Download or Move or copy.</p>' + progressBox(),
      actions: [{ label: 'Cancel', close: true }, { label: 'Delete ' + plural(items.length, 'photo'), danger: true, id: 'ga-del-go', fn: go }],
      focus: 'cancel'
    });
    function go() {
      running = true;
      $('ga-del-go').disabled = true;
      G.files.remove(items.map(function (it) { return it.key; }), { onProgress: function (p) { runProgress(p.done, p.total || items.length, 'Deleted ' + p.done + ' of ' + (p.total || items.length)); } }).then(function (res) {
        running = false;
        res = res || [];
        var ok = res.filter(function (r) { return r.ok; }), bad = res.filter(function (r) { return !r.ok; });
        if (A().viewerKey() && ok.some(function (r) { return r.key === A().viewerKey(); })) A().closeViewer();
        if (!bad.length) { close(); A().toast('Deleted ' + plural(ok.length, 'photo') + '.'); return; }
        runProgress(1, 1, 'Deleted ' + ok.length + '. ' + plural(bad.length, 'photo') + ' could not be deleted:');
        runErrors(bad.map(function (r) { return { name: nameOf(r.key), error: errText(r.error) }; }));
        setActions([{ label: 'Done', primary: true, close: true }]);
      }, function (e) { running = false; runProgress(0, 1, errText(e)); setActions([{ label: 'Close', close: true }]); });
    }
  }
  function forget(f) {
    if (!f) return;
    var stored = f.kind === 'stored';
    open({
      title: stored ? 'Remove “' + f.name + '” from this browser?' : 'Forget “' + f.name + '”?', cls: stored ? 'ga-danger' : '',
      body: stored
        ? '<p>The copies of these photos kept in this browser are deleted, with their albums and tags here. Photos you downloaded are not affected.</p>'
        : '<p>The gallery stops showing this folder and forgets its thumbnails, tags and album places. <b>The photos stay in the folder on your device.</b> You can add it again any time.</p>',
      actions: [{ label: 'Cancel', close: true }, stored ? { label: 'Remove from this browser', danger: true, fn: go } : { label: 'Forget folder', primary: true, fn: go }],
      focus: stored ? 'cancel' : ''
    });
    function go() {
      G.folders.forget(f.id).then(function () {
        close();
        var app = A();
        if (app.st.source.id === f.id) app.setSource({ kind: 'all' });
        app.reloadFolders();
        app.toast(stored ? 'Removed from this browser.' : 'Forgot “' + f.name + '”. The photos are still in the folder.');
      }, function (e) { A().toast(errText(e)); });
    }
  }

  /* ---------- Albums ---------- */
  function newAlbum(keys, then) {
    open({
      title: 'New album',
      body: '<label class="ga-field"><span>Name</span><input type="text" id="ga-al-name" maxlength="80" autocomplete="off" autofocus></label>' +
        (keys.length ? '<p class="ga-help">' + plural(keys.length, 'photo') + ' will be added. An album only points to photos; they stay in their folders.</p>' : '<p class="ga-help">An album only points to photos; they stay in their folders.</p>'),
      actions: [{ label: 'Cancel', close: true }, { label: 'Make album', primary: true, fn: function () {
        var n = sel('#ga-al-name').value.trim();
        if (!n) { sel('#ga-al-name').focus(); return; }
        var a = { id: U.uid('al'), name: n, keys: keys.slice(), created: Date.now() };
        G.db.put('albums', a).then(function () { close(); A().reloadAlbums(); A().toast(keys.length ? 'Made “' + n + '” with ' + plural(keys.length, 'photo') + '.' : 'Made “' + n + '”.'); if (then) then(a); });
      } }]
    });
  }
  function album(items, anchor) {
    var keys = items.map(function (it) { return it.key; });
    var rows = A().st.albums.map(function (a) {
      return { label: a.name, sub: a.keys.length + ' photos', fn: function () {
        var set = new Set(a.keys), added = 0;
        keys.forEach(function (k) { if (!set.has(k)) { set.add(k); added++; } });
        a.keys = Array.from(set);
        G.db.put('albums', a).then(function () { A().reloadAlbums(); A().toast(added ? 'Added ' + plural(added, 'photo') + ' to “' + a.name + '”.' : 'Already in “' + a.name + '”.'); });
      } };
    });
    var inAlbum = A().st.source.kind === 'album' ? A().albumById(A().st.source.id) : null;
    if (inAlbum) rows.push({ sep: true }, { label: 'Take out of “' + inAlbum.name + '”', sub: 'The photos stay in their folders', fn: function () {
      var drop = new Set(keys);
      inAlbum.keys = inAlbum.keys.filter(function (k) { return !drop.has(k); });
      G.db.put('albums', inAlbum).then(function () { A().reloadAlbums(); A().toast('Took ' + plural(keys.length, 'photo') + ' out of the album.'); });
    } });
    rows.push({ sep: true }, { label: 'New album…', fn: function () { newAlbum(keys); } });
    A().openMenu(anchor, rows);
  }
  function renameAlbum(a) {
    open({
      title: 'Rename album',
      body: '<label class="ga-field"><span>Name</span><input type="text" id="ga-al-name" maxlength="80" value="' + esc(a.name) + '" autocomplete="off" autofocus></label>',
      actions: [{ label: 'Cancel', close: true }, { label: 'Rename', primary: true, fn: function () {
        var n = sel('#ga-al-name').value.trim(); if (!n) return;
        a.name = n; G.db.put('albums', a).then(function () { close(); A().reloadAlbums(); });
      } }]
    });
  }
  function deleteAlbum(a) {
    open({
      title: 'Delete the album “' + a.name + '”?',
      body: '<p>Only the album goes. <b>The photos stay in their folders.</b></p>',
      actions: [{ label: 'Cancel', close: true }, { label: 'Delete album', danger: true, fn: function () {
        G.db.del('albums', a.id).then(function () { close(); if (A().st.source.id === a.id) A().setSource({ kind: 'all' }); A().reloadAlbums(); A().toast('Deleted the album. The photos are still in their folders.'); });
      } }]
    });
  }

  /* ---------- Tags ---------- */
  function tags(items) {
    var app = A(), keys = items.map(function (it) { return it.key; });
    var all = {};
    Object.keys(app.st.meta).forEach(function (k) { (app.st.meta[k].tags || []).forEach(function (t) { all[t] = 1; }); });
    function countOf(t) { return keys.filter(function (k) { var m = app.st.meta[k]; return m && m.tags.indexOf(t) >= 0; }).length; }
    function chips() {
      return Object.keys(all).sort().map(function (t) {
        var n = countOf(t), state = n === keys.length ? 'true' : n ? 'mixed' : 'false';
        return '<button type="button" class="ga-chip" data-tag="' + esc(t) + '" aria-pressed="' + state + '">#' + esc(t) + '</button>';
      }).join('') || '<p class="ga-help">No tags yet. Type one above.</p>';
    }
    open({
      title: items.length === 1 ? 'Tags for “' + items[0].name + '”' : 'Tag ' + plural(items.length, 'photo'),
      body: '<label class="ga-field"><span>Add a tag</span><input type="text" id="ga-tg-new" maxlength="40" placeholder="holiday, invoices, family" autocomplete="off" autofocus></label>' +
        '<p class="ga-help">Press Enter to add. Tap a tag below to put it on or take it off.</p><div class="ga-chips ga-tagset" id="ga-tg-list">' + chips() + '</div>',
      actions: [{ label: 'Done', primary: true, close: true }],
      ready: function (b) {
        var inp = sel('#ga-tg-new');
        inp.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' && e.key !== ',') return;
          e.preventDefault();
          var ts = inp.value.split(',').map(function (s) { return s.trim().replace(/^#/, '').toLowerCase(); }).filter(Boolean);
          if (!ts.length) return;
          ts.forEach(function (t) { all[t] = 1; });
          app.setMeta(keys, function (m) { ts.forEach(function (t) { if (m.tags.indexOf(t) < 0) m.tags.push(t); }); }).then(function () { sel('#ga-tg-list').innerHTML = chips(); });
          inp.value = '';
        });
        b.addEventListener('click', function (e) {
          var c = e.target.closest('[data-tag]'); if (!c) return;
          var t = c.getAttribute('data-tag'), onNow = c.getAttribute('aria-pressed') !== 'true';
          app.setMeta(keys, function (m) { var i = m.tags.indexOf(t); if (onNow && i < 0) m.tags.push(t); if (!onNow && i >= 0) m.tags.splice(i, 1); }).then(function () { sel('#ga-tg-list').innerHTML = chips(); });
        });
      }
    });
  }

  /* ---------- View settings ---------- */
  function view() {
    var app = A(), p = app.prefs, g = app.grid;
    open({
      title: 'View',
      body: '<label class="ga-field"><span>Photo size</span><input type="range" id="ga-v-size" min="72" max="360" step="4" value="' + (p.tile || 176) + '"></label>' +
        '<div class="ga-seg" role="radiogroup" aria-label="Show photos"><label><input type="radio" name="ga-v-fit" value="cover"' + (p.fit !== 'contain' ? ' checked' : '') + '><span>Fill squares</span></label><label><input type="radio" name="ga-v-fit" value="contain"' + (p.fit === 'contain' ? ' checked' : '') + '><span>Whole photo</span></label></div>' +
        '<label class="ga-check"><input type="checkbox" id="ga-v-names"' + (A().captionsOn() ? ' checked' : '') + '><span>Show file names</span></label>' +
        '<h3 class="ga-sub-h">Kept on this device</h3><p class="ga-help" id="ga-v-use">Working it out…</p>' +
        '<p class="ga-help">' + esc(app.PRIVACY) + '</p>',
      actions: [{ label: 'Remove thumbnails', fn: function () { G.db.clear('thumbs').then(function () { if (G.thumbs.forget) G.thumbs.forget(G.index.all().map(function (it) { return it.key; })); app.refresh(); usage(); app.toast('Thumbnails removed. They are made again as you look.'); }); } }, { label: 'Done', primary: true, close: true }],
      ready: function (b) {
        b.addEventListener('input', function (e) { if (e.target.id === 'ga-v-size') { p.tile = +e.target.value; g.setTile(p.tile); save(); } });
        b.addEventListener('change', function (e) {
          if (e.target.name === 'ga-v-fit') { p.fit = e.target.value; g.setFit(p.fit); save(); }
          if (e.target.id === 'ga-v-names') { p.captions = e.target.checked; g.setCaptions(p.captions); save(); }
        });
        usage();
      }
    });
    function save() { try { localStorage.setItem('le-gallery', JSON.stringify(p)); } catch (e) {} }
    function usage() {
      G.db.usage().then(function (u) {
        var el = sel('#ga-v-use'); if (!el) return;
        var t = u.thumbs || { bytes: 0, count: 0 }, b = u.blobs || { bytes: 0, count: 0 };
        el.textContent = 'Thumbnails: ' + U.fmtBytes(t.bytes) + ' for ' + t.count.toLocaleString() + ' photos.' + (b.count ? ' Photos kept in this browser: ' + U.fmtBytes(b.bytes) + '.' : '') + ' Names, dates, albums and tags: ' + U.fmtBytes(((u.items || {}).bytes || 0) + ((u.meta || {}).bytes || 0) + ((u.albums || {}).bytes || 0)) + '.';
      }, function () {});
    }
  }

  G.dialogs = { open: open, close: close, rename: rename, bulk: bulk, move: move, remove: remove, forget: forget, newAlbum: newAlbum, album: album,
    renameAlbum: renameAlbum, deleteAlbum: deleteAlbum, tags: tags, view: view, resumeNotice: resumeNotice };
})();
