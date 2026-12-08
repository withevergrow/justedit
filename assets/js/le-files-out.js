/* JustEdit: what leaves in an editable file. A design pack, a design file or a send to another studio can hold more than
   the page shows: photos that were added and not used, earlier sizes, where a photo was taken, notes, hidden parts. This
   module finds it (audit, photoDetails), takes it out of a COPY (clean) and draws the one section that says so (sheet).
   The open design and the stored photos are never changed. Studio module 'filesout'; needs le-privacy.js for photos.

   LE.filesOut.audit(project) → { unused: [id], history, notes, brandNotes: bool, hiddenPages, hiddenLayers, covers, photos,
       coverPage }   counts; no pixels are read. coverPage: the first page where a cover lies over a photo, or -1.
   LE.filesOut.photoDetails(project, { blobs }) → Promise<{ located, detailed, left, raw }>   photos with a place, photos
       with any private detail (both can be removed), and photos that keep theirs because the type cannot be rewritten
       (raw: how many of those are camera RAW originals).
   LE.filesOut.clean(project, keep, { blobs }) → Promise<{ project, blobs: { id: Blob }, removed: { unused, history, notes,
       details, names }, left }>   Give project and blobs to LE.project.exportFile(project, { blobs }) or
       LE.design.exportText(project, { blobs }). keep is one of PROFILES, or your own: true keeps that part. A part that is
       not named is left out, except notes and brandNotes, which stay unless they are false.
       A cleaned photo has a new SHA-256, so its id changes everywhere in the copy (layers, masks, effects, earlier sizes).
   LE.filesOut.sheet(c, kind, { project, blobs, onChange }) → Promise<{ el, found, keep, clean }>   the section "What goes in
       this file" for your own dialog. kind: 'pack', 'design' or 'link'. Put el in the dialog (it is hidden when there is
       nothing to say: found is false). keep() → what is chosen now. clean() → clean() with that choice. onChange(keep)
       runs when the person changes a tick.
   LE.filesOut.pack(c, { project, thumb }) → Promise<Blob | null>   Download design pack: straight away when there is nothing
       to say, else one dialog with the section and one button. null: closed without a download. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var PROFILES = {
    share: { unused: false, history: false, details: false, names: false, notes: true },
    link: { notes: false, brandNotes: false },
    keep: { unused: true, history: true, details: true, names: true, notes: true, brandNotes: true }
  };
  var EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/bmp': 'bmp' };
  var IDS = /[a-f0-9]{64,}/g;   /* a longer run is not an id */
  var DATA_PIC = /data:image\/[a-z0-9.+-]+;base64,(?:[A-Za-z0-9+\/=\s]|\\[nrt])+/g;
  var REDACTED = /-redacted(?:\.\w+)?$/i;

  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function keepOf(k) {
    k = k || PROFILES.share;
    return { unused: !!k.unused, history: !!k.history, details: !!k.details, names: !!k.names, notes: k.notes !== false, brandNotes: k.brandNotes !== false };
  }
  function studioOf(p) { return (p.meta && p.meta.studio) || {}; }
  function layersOf(pages) { return [].concat.apply([], (pages || []).map(function (d) { return (d && d.layers) || []; })); }
  function earlier(p) {
    var out = (p.sizeHistory || []).map(function (e) { return e && e.before; });
    out.push(studioOf(p).anchor);
    return out.filter(Boolean);
  }
  function isRedacted(p, id) { return REDACTED.test((p.assets && p.assets[id] && p.assets[id].name) || ''); }

  /* ---------- what is inside ---------- */
  /* The original behind a photo effect (Reset brings it back) belongs to its layer, unless covers were applied to that photo since. */
  function liveFx(p, layers) {
    var fx = studioOf(p).fx || {}, out = {};
    layers.forEach(function (l) { if (l && fx[l.id] && !isRedacted(p, l.src)) out[l.id] = fx[l.id]; });
    return out;
  }
  function unusedIds(p, withEarlier) {
    var st = Object.assign({}, studioOf(p)), pages = (p.pages || []).concat(withEarlier ? earlier(p) : []), used = {};
    delete st.anchor;
    st.fx = liveFx(p, layersOf(pages));
    (JSON.stringify([pages, st]).match(IDS) || []).forEach(function (id) { used[id] = 1; });
    return Object.keys(p.assets || {}).filter(function (id) { return !used[id]; });
  }
  function boxOf(l) {
    var w = Number(l.w) || 0, h = Number(l.h) || 0, cx = (Number(l.x) || 0) + w / 2, cy = (Number(l.y) || 0) + h / 2;
    if (l.rotation) w = h = Math.sqrt(w * w + h * h);
    return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
  }
  function meet(a, b) { a = boxOf(a); b = boxOf(b); return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1; }
  function audit(project) {
    var p = project || {}, st = studioOf(p), brand = (st.brand && st.brand.data) || {};
    var out = {
      unused: unusedIds(p, false), history: earlier(p).length, notes: (st.notes || []).length,
      brandNotes: ['tone', 'do', 'dont'].some(function (k) { return !!(brand[k] && brand[k].length); }),
      hiddenPages: 0, hiddenLayers: 0, covers: 0, photos: 0, coverPage: -1
    };
    out.photos = Object.keys(p.assets || {}).length - out.unused.length;
    (p.pages || []).forEach(function (d, n) {
      if (d.hidden) out.hiddenPages++;
      (d.layers || []).forEach(function (l, i) {
        if (l.visible === false) { out.hiddenLayers++; return; }
        if (!l.redact) return;
        /* A cover counts while the thing under it is still whole. Photos with applied covers have nothing left to show. */
        var under = d.layers.slice(0, i).filter(function (u) { return /^(?:image|text|svg|path)$/.test(u.type) && !u.redact && meet(u, l) && !(u.type === 'image' && isRedacted(p, u.src)); });
        var bg = d.background && d.background.type === 'image' && d.background.src;
        if (under.length || (bg && !isRedacted(p, bg))) out.covers++;
        if (out.coverPage < 0 && under.some(function (u) { return u.type === 'image'; })) out.coverPage = n;
      });
    });
    return out;
  }

  /* ---------- photos ---------- */
  function lib() {
    if (LE.privacy) return Promise.resolve(LE.privacy);
    return (LE.modules && LE.modules.need ? LE.modules.need('privacylib') : Promise.reject()).then(function () { if (!LE.privacy) throw 0; return LE.privacy; })
      .catch(function () { throw new Error('The photo check did not load, so no file was made. Check your connection and try again.'); });
  }
  /* fn(item) for every item, four at a time. */
  function each(list, fn) {
    var at = 0;
    function next() { return at < list.length ? Promise.resolve(fn(list[at++])).then(next) : null; }
    return Promise.all([next(), next(), next(), next()]);
  }
  function has4(b, words) {
    for (var i = 0; i + 4 <= b.length; i++) {
      for (var w = 0; w < words.length; w++) if (b[i] === words[w].charCodeAt(0) && b[i + 1] === words[w].charCodeAt(1) && b[i + 2] === words[w].charCodeAt(2) && b[i + 3] === words[w].charCodeAt(3)) return true;
    }
    return false;
  }
  /* Our own PNGs hold data the photo needs: a camera RAW original ('raw', camera details and all) or HDR light values ('hdr',
     nothing private). They are never rewritten (le-raw-layer.js "PNG helpers"). */
  function ownPng(b) {
    if (b[0] !== 0x89 || b[1] !== 0x50) return '';
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), plain = true, hdr = false;
    for (var o = 8; o + 12 <= b.length; o += 12 + dv.getUint32(o)) {
      var t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      if (t === 'leRw') return 'raw';
      if (t === 'tEXt' && String.fromCharCode.apply(null, b.subarray(o + 8, o + 15)) === 'le-hdr\0') hdr = true;
      else if (!/^(?:IHDR|IDAT|IEND)$/.test(t)) plain = false;
    }
    return hdr && plain ? 'hdr' : '';
  }
  /* GIF, BMP and AVIF cannot be rewritten here. Can this one hold private details? When in doubt: yes. */
  function mayHide(b, kind) {
    if (kind === 'bmp') return b.length > ((b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0) + 3;   /* something after the picture */
    if (kind === 'avif') return has4(b, ['Exif', 'mime', 'uri ']);
    if (kind !== 'gif') return true;
    var p = 13 + (b[10] & 0x80 ? 3 << ((b[10] & 7) + 1) : 0);
    var blocks = function () { while (p < b.length && b[p]) p += b[p] + 1; p++; };
    while (p < b.length) {
      if (b[p] === 0x3b) return b.length > p + 1;
      if (b[p] === 0x2c) { p += 10 + (b[p + 9] & 0x80 ? 3 << ((b[p + 9] & 7) + 1) : 0) + 1; blocks(); continue; }
      if (b[p] !== 0x21) return true;
      var app = b[p + 1] === 0xff ? String.fromCharCode.apply(null, b.subarray(p + 3, p + 14)) : '';
      if (b[p + 1] !== 0xf9 && !/^(?:NETSCAPE2\.0|ANIMEXTS1\.0|ICCRGBG1012)$/.test(app)) return true;
      p += 2; blocks();
    }
    return true;
  }
  function kindsOf(rep) {
    var on = rep ? rep.items.filter(function (it) { return it.group !== 'file' && !it.derived && it.sensitive; }) : [];
    return { located: !!(rep && rep.reveals && rep.reveals.location), detailed: on.length > 0 };
  }
  function rewrites(b) { return /^(?:jpeg|png|webp)$/.test(LE.privacy.detect(b)); }
  var SEEN = {};   /* by photo id (the SHA-256 of the bytes), so an answer never goes stale */
  function look(b) {
    var own = ownPng(b);
    if (own) return Promise.resolve({ located: false, detailed: false, left: own === 'raw', raw: own === 'raw' });
    var stuck = !rewrites(b) && mayHide(b, LE.privacy.detect(b));
    return LE.privacy.inspect(b).then(function (rep) {
      /* Damaged in part: only trying to clean it tells. */
      if (!stuck && rep.warnings.length && rewrites(b)) return scrub(b).then(function (r) { stuck = r.left; return rep; });
      return rep;
    }).then(function (rep) { var k = kindsOf(rep); return { located: k.located && !stuck, detailed: k.detailed && !stuck, left: stuck }; });
  }
  /* → { bytes: new bytes or null when nothing changed, type, left, detailed } */
  function scrub(b) {
    var own = ownPng(b);
    if (own) return Promise.resolve({ bytes: null, left: own === 'raw', detailed: false });
    if (!rewrites(b)) return Promise.resolve({ bytes: null, left: mayHide(b, LE.privacy.detect(b)), detailed: false });
    return LE.privacy.clean(b, { keep: 'none', reencode: false }).then(function (r) {
      if (!r.ok) return { bytes: null, left: true, detailed: false };
      return { bytes: LE.privacy.sameBytes(b, r.bytes) ? null : r.bytes, type: r.blob.type, left: !r.verified, detailed: kindsOf(r.before).detailed };
    });
  }
  function blobOf(id, blobs) { return blobs && blobs[id] ? Promise.resolve(blobs[id]) : LE.project.getAsset(id).catch(function () { return null; }); }
  function bytesOf(blob) { return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  /* Pictures written into the design itself: inside an SVG, a brand logo, the picture of a QR code. */
  function dataPics(json) { var seen = {}; (json.match(DATA_PIC) || []).forEach(function (u) { seen[u] = 1; }); return Object.keys(seen); }
  function fromData(u) {
    try { var s = atob(u.slice(u.indexOf(',') + 1).replace(/\\[nrt]|\s/g, '')), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; } catch (e) { return null; }
  }
  function toData(b, type) { var s = ''; for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return 'data:' + type + ';base64,' + btoa(s); }
  function leave(p, k) {   /* the copy without the parts that need no photo work */
    var st = studioOf(p), n = { unused: 0, history: 0, notes: 0, details: 0, names: 0 };
    if (!k.history) {
      n.history = earlier(p).length;
      if (p.sizeHistory) p.sizeHistory = [];
      delete st.anchor;
      /* What the studio remembers about layers that are gone: the text of a deleted QR code, the photo behind an effect. */
      var live = {};
      layersOf(p.pages).forEach(function (l) { live[l.id] = 1; });
      ['qr', 'icons', 'fx'].forEach(function (m) { Object.keys(st[m] || {}).forEach(function (id) { if (!live[id]) delete st[m][id]; }); });
    }
    if (!k.unused) {
      if (st.fx) st.fx = liveFx(p, layersOf((p.pages || []).concat(earlier(p))));
      var drop = unusedIds(p, true);
      n.unused = drop.length;
      drop.forEach(function (id) { delete p.assets[id]; });
    }
    if (!k.notes && st.notes) { n.notes = st.notes.length; delete st.notes; }
    if (!k.brandNotes && st.brand && st.brand.data) ['tone', 'do', 'dont'].forEach(function (x) { delete st.brand.data[x]; });
    return n;
  }
  function photoDetails(project, opts) {
    var p = copy(project), out = { located: 0, detailed: 0, left: 0, raw: 0 };
    leave(p, keepOf());
    var ids = Object.keys(p.assets || {}).slice(0, 400), pics = dataPics(JSON.stringify(p));
    if (!ids.length && !pics.length) return Promise.resolve(out);
    var add = function (r) { if (r) { if (r.located) out.located++; if (r.detailed) out.detailed++; if (r.left) out.left++; if (r.raw) out.raw++; } };
    return lib().then(function () {
      return each(ids, function (id) {
        if (SEEN[id]) return add(SEEN[id]);
        return blobOf(id, opts && opts.blobs).then(function (blob) { return blob && bytesOf(blob).then(look).then(function (r) { SEEN[id] = r; add(r); }); });
      });
    }).then(function () { return each(pics, function (u) { var b = fromData(u); return b && look(b).then(add); }); }).then(function () { return out; });
  }

  /* ---------- the copy ---------- */
  function stem(name) { return String(name || '').replace(/\.[^.]+$/, ''); }
  /* "IMG home address.jpg" → "photo-1.jpg", and the layers the studio named after the file. Credited library photos keep theirs. */
  function plainNames(p) {
    var bases = {}, label = {}, n = 0, changed = 0;
    Object.keys(p.assets || {}).forEach(function (id) {
      var a = p.assets[id], base = stem(a.name);
      n++;
      if (a.source || !base) return;
      var next = 'photo-' + n + (REDACTED.test(a.name) ? '-redacted' : '') + '.' + (EXT[a.type] || 'img');   /* the mark says the covers are applied */
      if (a.name !== next) { a.name = next; changed++; }
      if (/^(?:photo|image|picture)(?:[ -]?\d+)?$/i.test(base)) return;
      bases[base.slice(0, 40)] = label[id] = { base: base, text: 'Photo ' + n };
    });
    layersOf((p.pages || []).concat(earlier(p))).forEach(function (l) {
      if (l.type !== 'image') return;
      if (l.raw && l.raw.source && l.raw.source.name) l.raw.source.name = 'photo.' + String(l.raw.source.format || 'raw').toLowerCase();
      if (!l.name) return;
      var own = label[l.src];
      if (own && (own.base.slice(0, 40) === l.name || (l.name.length > 2 && own.base.indexOf(l.name + '-') === 0))) l.name = own.text;
      else if (Object.prototype.hasOwnProperty.call(bases, l.name)) l.name = bases[l.name].text;
    });
    return changed;
  }
  function clean(project, keep, opts) {
    var k = keepOf(keep), p = copy(project), given = (opts && opts.blobs) || {}, blobs = {}, left = 0;
    var n = leave(p, k);
    var ids = Object.keys(p.assets || {});
    ids.forEach(function (id) { if (given[id]) blobs[id] = given[id]; });
    var json = JSON.stringify(p), pics = k.details ? [] : dataPics(json), work = !k.details && (ids.length || pics.length);
    return (work ? lib() : Promise.resolve()).then(function () {
      if (!work) return;
      var now = {}, info = {};
      return each(ids, function (id) {
        return blobOf(id, given).then(function (blob) {
          if (!blob) return;   /* the export says which photo is missing */
          blobs[id] = blob;
          return bytesOf(blob).then(scrub).then(function (r) {
            if (r.left) left++;
            if (!r.bytes) return;
            if (r.detailed) n.details++;
            var fresh = new Blob([r.bytes], { type: r.type });
            return LE.project.hash(fresh).then(function (h) { delete blobs[id]; now[id] = h; info[h] = fresh; });
          });
        });
      }).then(function () {
        return each(pics, function (u) {
          var b = fromData(u);
          return b && scrub(b).then(function (r) { if (r.left) left++; if (r.bytes) { if (r.detailed) n.details++; json = json.split(u).join(toData(r.bytes, r.type)); } });
        });
      }).then(function () {
        /* One pass: an id that is also the new id of another photo is never swapped twice. */
        p = JSON.parse(json.replace(IDS, function (id) { return Object.prototype.hasOwnProperty.call(now, id) ? now[id] : id; }));
        Object.keys(info).forEach(function (h) { blobs[h] = info[h]; if (p.assets[h]) { p.assets[h].type = info[h].type; p.assets[h].bytes = info[h].size; } });
      });
    }).then(function () {
      if (!k.names) n.names = plainNames(p);
      return { project: p, blobs: blobs, removed: n, left: left };
    });
  }

  /* ---------- the section and the dialog ---------- */
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more); }
  function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function list(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function sheet(c, kind, opts) {
    opts = opts || {};
    var project = opts.project || c.S.project, isOpen = project === c.S.project;
    if (isOpen && c.syncProject) c.syncProject();
    var a = audit(project), keep = Object.assign({}, kind === 'link' ? PROFILES.link : PROFILES.share);
    var el = c.h('<section class="sxo" aria-label="What goes in this file" hidden></section>');
    var out = {
      el: el, found: false, audit: a,
      keep: function () { return Object.assign({}, keep); },
      clean: function () { return clean(project, keep, { blobs: opts.blobs }); }
    };
    if (kind === 'link') return Promise.resolve(out);
    return photoDetails(project, { blobs: opts.blobs }).then(function (d) {
      out.photos = d;
      var pack = kind === 'pack', rows = [];
      if (pack && a.unused.length) rows.push({ k: 'unused', t: 'Photos you added but did not use (' + a.unused.length + ')', s: many(a.unused.length, 'photo', 'photos') + ' you did not use' });
      if (pack && a.history) rows.push({ k: 'history', t: 'Earlier sizes of this design, kept so you can go back', s: 'earlier sizes' });
      if (d.detailed) rows.push({ k: 'details', t: 'Where and when photos were taken, and the camera (' + many(d.detailed, 'photo', 'photos') + ')', s: d.located ? 'where and when photos were taken' : 'when photos were taken and the camera' });
      if (a.notes) rows.push({ k: 'notes', t: 'Notes to your assistant (' + a.notes + ')', s: many(a.notes, 'note', 'notes') + ' to your assistant' });
      var hidden = [a.hiddenPages && 'hidden pages', a.hiddenLayers && 'hidden layers', a.covers && 'covered parts'].filter(Boolean);
      out.found = !!(rows.length || d.left || hidden.length);
      if (!out.found) return out;
      if (rows.length && a.photos) rows.push({ k: 'names', t: 'The file names of your photos', s: '' });
      el.innerHTML = '<h3>What goes in this file</h3>';
      if (rows.length) {
        var id = 'sxo-' + Math.random().toString(36).slice(2, 8);
        var sum = c.h('<p class="sxo-sum" role="status"></p>');
        var more = c.h('<button type="button" class="sx-link sxo-more" aria-expanded="false" aria-controls="' + id + '">Change what is included</button>');
        var box = c.h('<div class="sxo-rows" role="group" aria-label="Tick what to include" id="' + id + '" hidden></div>');
        var say = function () {
          var pick = function (on) { return rows.filter(function (r) { return r.s && !!keep[r.k] === on; }).map(function (r) { return r.s; }); };
          var no = pick(false), yes = pick(true);
          sum.textContent = [no.length && 'Left out: ' + list(no) + '.', yes.length && 'Included: ' + list(yes) + '.'].filter(Boolean).join(' ');
        };
        rows.forEach(function (r) {
          var row = c.h('<label class="sxo-row"><input type="checkbox" data-keep="' + r.k + '"><span></span></label>'), input = row.querySelector('input');
          row.querySelector('span').textContent = r.t;
          input.checked = !!keep[r.k];
          input.onchange = function () { keep[r.k] = input.checked; say(); if (opts.onChange) opts.onChange(out.keep()); };
          box.appendChild(row);
        });
        var all = c.h('<button type="button" class="btn btn-ghost btn-sm sxo-all">Include everything</button>');
        all.onclick = function () {
          keep = Object.assign({}, PROFILES.keep);
          [].forEach.call(box.querySelectorAll('input'), function (i) { i.checked = true; });
          say();
          if (opts.onChange) opts.onChange(out.keep());
        };
        box.appendChild(all);
        more.onclick = function () { box.hidden = !box.hidden; more.setAttribute('aria-expanded', String(!box.hidden)); };
        say();
        el.appendChild(sum); el.appendChild(more); el.appendChild(box);
      }
      if (d.raw) el.appendChild(c.h('<p class="sxo-note" data-raw>' + (d.raw === 1 ? '1 camera RAW original goes with its details: where and when it was taken, and the camera.' : d.raw + ' camera RAW originals go with their details: where and when they were taken, and the camera.') + '</p>'));
      var stuck = d.left - d.raw;
      if (stuck) el.appendChild(c.h('<p class="sxo-note" data-left>' + (stuck === 1 ? '1 photo is in a format that keeps its details. Use Photo privacy on it first.' : stuck + ' photos are in a format that keeps their details. Use Photo privacy on them first.') + '</p>'));
      if (hidden.length) {
        el.appendChild(c.h('<p class="sxo-note" data-hidden>' + upper(list(hidden)) + ' stay in this file, and the person you send it to can show them again.</p>'));
        var acts = c.h('<div class="sxo-acts"></div>'), b;
        if (isOpen && a.coverPage >= 0) {
          b = c.h('<button type="button" class="btn btn-ghost btn-sm" data-covers>Apply covers first</button>');
          b.onclick = function () {
            c.closeModal();
            Promise.resolve(c.S.project.activePage !== a.coverPage ? c.switchPage(a.coverPage) : null).then(function () { c.cmd('redactBake'); });
          };
          acts.appendChild(b);
        }
        if (isOpen) {   /* only a flat picture has nothing under it */
          b = c.h('<button type="button" class="btn btn-ghost btn-sm" data-picture>Send a picture instead</button>');
          b.onclick = function () { c.closeModal(); c.openPanel('export'); };
          acts.appendChild(b);
        }
        if (acts.childNodes.length) el.appendChild(acts);
      }
      el.hidden = false;
      return out;
    });
  }
  function write(c, r, thumb, name) {
    return LE.project.exportFile(r.project, { thumb: thumb, blobs: r.blobs }).then(function (blob) { c.download(blob, LE.files.nameFor(c.safeName(name), 'pack')); return blob; });
  }
  function pack(c, opts) {
    opts = opts || {};
    var project = opts.project || c.S.project;
    return sheet(c, 'pack', { project: project }).then(function (s) {
      if (!s.found) return s.clean().then(function (r) { return write(c, r, opts.thumb, project.name); });
      return new Promise(function (res) {
        var box = c.h('<div class="sxo-save"><p class="sxo-lead">A design pack (.jepack) holds the design and its photos in one file.</p></div>');
        var row = c.h('<div class="sxo-go"><button type="button" class="btn btn-gold" data-go>' + c.ic('download') + '<span>Download design pack</span></button></div>'), go = row.querySelector('button');
        box.appendChild(s.el); box.appendChild(row);
        c.openModal('Download <em>design pack</em>', box);
        go.onclick = function () {
          go.disabled = true;
          go.querySelector('span').textContent = 'Packing…';
          s.clean().then(function (r) { return box.isConnected ? write(c, r, opts.thumb, project.name) : null; }).then(function (blob) {
            res(blob);
            if (box.isConnected) c.closeModal();
          }).catch(function (err) {
            go.disabled = false;
            go.querySelector('span').textContent = 'Download design pack';
            c.toast((err && err.message) || 'Could not make the design pack.');
          });
        };
        setTimeout(function () { if (go.isConnected) go.focus(); }, 0);
        c.S.onModalClose = function () { res(null); };   /* closed without a download */
      });
    });
  }

  LE.filesOut = { PROFILES: PROFILES, audit: audit, photoDetails: photoDetails, clean: clean, sheet: sheet, pack: pack };
})();
