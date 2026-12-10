/* JustEdit Gallery: sort, filter, search and group (G.query), and rename patterns (G.rename). Pure functions over items;
   no storage, no DOM. docs/GALLERY.md */
(function () {
  'use strict';
  var G = window.LEGallery = window.LEGallery || {};
  if (G.query) return;
  var U = G.util;

  var collator = (function () { try { return new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); } catch (e) { return null; } })();
  function cmpText(a, b) { return collator ? collator.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0); }
  /* Date taken falls back to the file's date, so photos without camera details still sort sensibly among the rest. */
  function when(it) { return it.taken || it.mtime || 0; }
  function stem(name) { return String(name).replace(/\.[^.]+$/, ''); }

  var SORTS = {
    taken: { label: 'Date taken', key: when, dflt: 'desc' },
    mtime: { label: 'Date changed', key: function (it) { return it.mtime || 0; }, dflt: 'desc' },
    name: { label: 'Name', text: true, key: function (it) { return it.name; }, dflt: 'asc' },
    size: { label: 'File size', key: function (it) { return it.size || 0; }, dflt: 'desc' },
    type: { label: 'Type', text: true, key: function (it) { return (it.ext || '') + ' ' + it.name; }, dflt: 'asc' },
    dims: { label: 'Dimensions', key: function (it) { return (it.w || 0) * (it.h || 0); }, dflt: 'desc' }
  };

  function sort(items, by, dir) {
    var s = SORTS[by] || SORTS.taken;
    var d = (dir || s.dflt) === 'asc' ? 1 : -1;
    /* Decorate once: keys are read n times, not n log n. */
    var rows = items.map(function (it, i) { return { it: it, k: s.key(it), i: i }; });
    rows.sort(function (a, b) {
      var c = s.text ? cmpText(a.k, b.k) : (a.k - b.k);
      if (!c) c = cmpText(a.it.name, b.it.name);
      if (!c) c = a.i - b.i;
      return c * d;
    });
    return rows.map(function (r) { return r.it; });
  }

  /* Search: words match the name, folder path, type, camera, lens and tags. Field words narrow:
     type:png  camera:canon  lens:50mm  year:2024  tag:holiday  in:Trip  iso>800  wide:4000 (at least 4000 px wide) */
  function parse(q) {
    var terms = [];
    String(q || '').toLowerCase().replace(/"([^"]*)"|(\S+)/g, function (m, quoted, word) {
      var t = quoted != null ? quoted : word;
      var f = /^(type|ext|camera|lens|year|tag|in|folder|iso|wide|high|month)([:<>=])(.+)$/.exec(t);
      if (f) terms.push({ field: f[1] === 'ext' ? 'type' : f[1] === 'folder' ? 'in' : f[1], op: f[2], v: f[3] });
      else if (t) terms.push({ v: t });
      return m;
    });
    return terms;
  }
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function num(op, have, want) { want = parseFloat(want); if (isNaN(want)) return true; return op === '>' ? have > want : op === '<' ? have < want : have >= want; }
  function matcher(terms, metaOf) {
    if (!terms.length) return null;
    return function (it) {
      var ex = it.exif || {};
      var cam = ((ex.make || '') + ' ' + (ex.model || '')).toLowerCase();
      var tags = ((metaOf && metaOf(it.key)) || {}).tags || [];
      var tagText = tags.join(' ').toLowerCase();
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], v = t.v;
        if (!t.field) {
          var hay = (it.path + ' ' + (it.ext || '') + ' ' + cam + ' ' + (ex.lens || '') + ' ' + tagText).toLowerCase();
          if (hay.indexOf(v) < 0) return false;
          continue;
        }
        switch (t.field) {
          case 'type': if ((it.ext || '').indexOf(v.replace(/^\./, '')) !== 0 && !(v === 'jpg' && it.ext === 'jpeg') && !(v === 'raw' && it.type === 'image/x-raw')) return false; break;
          case 'camera': if (cam.indexOf(v) < 0) return false; break;
          case 'lens': if (String(ex.lens || '').toLowerCase().indexOf(v) < 0) return false; break;
          case 'year': if (!when(it) || String(new Date(when(it)).getFullYear()) !== v) return false; break;
          case 'month': { var mi = MONTHS.indexOf(v.slice(0, 3)); var mo = mi >= 0 ? mi : parseInt(v, 10) - 1; if (!when(it) || new Date(when(it)).getMonth() !== mo) return false; break; }
          case 'tag': if (!tags.some(function (x) { return x.toLowerCase().indexOf(v) === 0; })) return false; break;
          case 'in': if ((it.dir || '').toLowerCase().indexOf(v) < 0) return false; break;
          case 'iso': if (!num(t.op === ':' ? '=' : t.op, ex.iso || 0, v)) return false; break;
          case 'wide': if (!num(t.op === ':' ? '=' : t.op, it.w || 0, v)) return false; break;
          case 'high': if (!num(t.op === ':' ? '=' : t.op, it.h || 0, v)) return false; break;
        }
      }
      return true;
    };
  }

  /* filter: { folder, dir (with sub folders), album: Set of keys, fav, tag, kind: 'photo'|'raw'|'heic'|'gif'|'png'..., orient, q } */
  function filter(items, f, metaOf) {
    f = f || {};
    var m = matcher(parse(f.q), metaOf);
    return items.filter(function (it) {
      if (f.folder && it.folder !== f.folder) return false;
      if (f.dir != null && f.dir !== '' && it.dir !== f.dir && it.dir.indexOf(f.dir + '/') !== 0) return false;
      if (f.album && !f.album.has(it.key)) return false;
      if (f.fav && !((metaOf && metaOf(it.key)) || {}).fav) return false;
      if (f.tag && (((metaOf && metaOf(it.key)) || {}).tags || []).indexOf(f.tag) < 0) return false;
      if (f.kind) {
        if (f.kind === 'raw' ? it.type !== 'image/x-raw' : f.kind === 'jpg' ? !/^jpe?g$/.test(it.ext) : it.ext !== f.kind) return false;
      }
      if (f.orient && it.w && it.h) {
        var o = it.w > it.h * 1.05 ? 'landscape' : it.h > it.w * 1.05 ? 'portrait' : 'square';
        if (o !== f.orient) return false;
      }
      if (f.recent && (Date.now() - (it.mtime || 0)) > f.recent) return false;
      return !m || m(it);
    });
  }

  /* Sections for the grid: by month when sorting by a date, by type when sorting by type, none otherwise. */
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function group(items, by) {
    if (by !== 'taken' && by !== 'mtime' && by !== 'type') return [{ id: 'all', title: '', items: items }];
    var out = [], cur = null;
    items.forEach(function (it) {
      var id, title;
      if (by === 'type') { id = 't-' + (it.ext || '?'); title = (it.ext || 'Other').toUpperCase(); }
      else {
        var t = by === 'taken' ? when(it) : it.mtime;
        if (!t) { id = 'none'; title = 'No date'; }
        else { var d = new Date(t); id = 'm-' + d.getFullYear() + '-' + d.getMonth(); title = MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear(); }
      }
      if (!cur || cur.id !== id) {
        /* The same month can come back (no-date files sorted by file date): join it to the section already made. */
        var again = null;
        for (var i = 0; i < out.length; i++) if (out[i].id === id) { again = out[i]; break; }
        cur = again || { id: id, title: title, items: [] };
        if (!again) out.push(cur);
      }
      cur.items.push(it);
    });
    out.forEach(function (s) { s.sub = s.items.length + (s.items.length === 1 ? ' photo' : ' photos'); });
    return out;
  }

  G.query = { SORTS: SORTS, sort: sort, filter: filter, group: group, parse: parse, when: when };

  /* ---------- Rename patterns ----------
     Tokens: {name} original name without extension, {n} counter, {n:3} counter padded to 3 digits, {date} date taken
     (else the file's date) as YYYY-MM-DD, {date:YYYYMMDD_HHmmss} any layout of YYYY YY MM DD HH mm ss, {time} HH-mm-ss,
     {folder} the folder it is in, {camera} camera model, {w} and {h} pixel size, {ext} the extension.
     The extension is kept and added at the end unless the pattern already ends in .{ext}. */
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function fmtDate(t, layout) {
    if (!t) return '';
    var d = new Date(t);
    var map = { YYYY: d.getFullYear(), YY: pad(d.getFullYear() % 100, 2), MM: pad(d.getMonth() + 1, 2), DD: pad(d.getDate(), 2),
      HH: pad(d.getHours(), 2), mm: pad(d.getMinutes(), 2), ss: pad(d.getSeconds(), 2) };
    return String(layout || 'YYYY-MM-DD').replace(/YYYY|YY|MM|DD|HH|mm|ss/g, function (k) { return map[k]; });
  }
  function apply(pattern, it, n, o) {
    o = o || {};
    var name = stem(it.name), ext = it.ext || U.ext(it.name);
    var folder = (it.dir || '').split('/').pop() || o.rootName || '';
    var out = String(pattern).replace(/\{(\w+)(?::([^}]*))?\}/g, function (m, k, arg) {
      switch (k) {
        case 'name': return name;
        case 'n': case 'num': case 'counter': return pad(n, arg ? Math.min(+arg || 1, 9) : (o.pad || 1));
        case 'date': return fmtDate(when(it), arg);
        case 'time': return fmtDate(when(it), arg || 'HH-mm-ss');
        case 'folder': return folder;
        case 'camera': return ((it.exif && it.exif.model) || '').replace(/[\\/:*?"<>|]/g, '').trim();
        case 'w': return it.w ? String(it.w) : '';
        case 'h': return it.h ? String(it.h) : '';
        case 'ext': return ext;
        default: return m;
      }
    });
    if (o.find) {
      if (o.regex) { try { out = out.replace(new RegExp(o.find, 'g' + (o.matchCase ? '' : 'i')), o.replace || ''); } catch (e) { /* the preview shows the pattern as invalid */ } }
      else out = out.replace(new RegExp(o.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g' + (o.matchCase ? '' : 'i')), function () { return o.replace || ''; });
    }
    if (o.case === 'lower') out = out.toLowerCase();
    else if (o.case === 'upper') out = out.toUpperCase();
    out = out.replace(/\s+/g, ' ').trim();
    if (ext && !/\{ext\}\s*$/.test(pattern) && !new RegExp('\\.' + ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i').test(out)) out += '.' + (o.case === 'upper' ? ext.toUpperCase() : o.case === 'lower' ? ext.toLowerCase() : ext);
    return out;
  }
  /* Preview every new name and flag problems before anything is written.
     names(folder, dir) -> Set of lower-case names already in that directory. */
  function preview(items, pattern, o, names) {
    o = o || {};
    var start = o.start != null ? +o.start : 1, step = o.step != null ? +o.step : 1;
    var width = String(start + step * Math.max(0, items.length - 1)).length;
    var opts = Object.assign({ pad: o.pad || width }, o);
    var renaming = {}, count = {};
    items.forEach(function (it) { renaming[(it.folder + '/' + it.dir + '/' + it.name).toLowerCase()] = 1; });
    var rows = items.map(function (it, i) {
      var to = apply(pattern, it, start + i * step, opts);
      var slot = (it.folder + '/' + it.dir + '/' + to).toLowerCase();
      count[slot] = (count[slot] || 0) + 1;
      return { key: it.key, it: it, slot: slot, from: it.name, to: to, error: '', same: to === it.name };
    });
    rows.forEach(function (r) {
      if (!U.validName(r.to)) r.error = 'Not a name a file can have';
      /* Every photo that would share a name is held back, so nothing is half done. */
      else if (count[r.slot] > 1) r.error = 'Same new name as another photo';
      else if (r.to.toLowerCase() !== r.from.toLowerCase() && !renaming[r.slot] && names && names(r.it.folder, r.it.dir).has(r.to.toLowerCase())) r.error = 'A file with this name is already there';
      delete r.it; delete r.slot;
    });
    return rows;
  }
  G.rename = { apply: apply, preview: preview, fmtDate: fmtDate,
    PRESETS: [
      { id: 'date-n', label: 'Date and number', pattern: '{date}_{n}' },
      { id: 'name-n', label: 'Name and number', pattern: '{name}_{n}' },
      { id: 'event', label: 'Your words and number', pattern: 'Holiday_{n:3}' },
      { id: 'date-time', label: 'Date and time taken', pattern: '{date:YYYYMMDD}_{time:HHmmss}' },
      { id: 'folder-n', label: 'Folder and number', pattern: '{folder}_{n:3}' },
      { id: 'camera', label: 'Camera, date, name', pattern: '{camera}_{date}_{name}' }
    ] };
})();
