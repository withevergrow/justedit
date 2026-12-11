/* JustEdit Design Studio: the Photos panel (rail "Photos", panel id "uploads") and Elements › Photos.
   Module "photospanel" in le-studio-lazy.js (deps: stockui, stock); styles in studio-photos.css.
   - One search box at the top. It searches this device's photos (by name), the JustEdit collection (offline, as you
     type) and, for a typed search only, the online libraries the person connected (LEStudioStock.findOnline: the gallery's
     own rule, so nothing leaves the device before someone types). Results come grouped: Your photos, Free photos, each
     with "See all", an LE.pk.drill page with Back.
   - Add photos and the drop zone are always at the top; collection chips with a picture sit under the search.
   - One click adds the photo (or fills the selected frame or photo slot). Dragging onto the page places it where it is
     released, onto a frame or a grid cell fills it. Hover shows the credit; the ⋯ menu (or a right-click or long press)
     has Add to page, Add and edit, Use as background, Fill the selected frame, Preview and quick edit, Favourite.
   window.LEStudioPhotos: { panel(c, body, o), doc(c, body), elOpen(c, host, opts), elSearch(q, n), elShelf(c, host) }. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  function S() { return window.LEStudioStock || null; }
  /* Folders on this device (le-studio-folders.js, module "folders"): loaded on first use, or at once when some were added
     before (localStorage le-folders). Its items are kind "folder"; changes arrive as window event "le-folders". */
  function F() { return window.LEStudioFolders || null; }
  function hasFolders() { try { return +localStorage.getItem('le-folders') > 0; } catch (e) { return false; } }
  function canFolders() { return typeof window.showDirectoryPicker === 'function' || 'webkitdirectory' in document.createElement('input'); }
  function withFolders(fn) {
    if (F()) { fn(F()); return; }
    if (LE.modules && LE.modules.need) LE.modules.need('folders').then(function () { if (F()) fn(F()); }, function () {});
  }
  function pk() { return LE.pk; }
  function div(cls) { var n = document.createElement('div'); if (cls) n.className = cls; return n; }

  /* Short names for the collection chips, the most asked-for first (owner, 19 Nov 2026). */
  var SHORT = {
    'nature-botanical': 'Nature', 'portrait-lifestyle': 'People', food: 'Food', 'business-office': 'Business',
    'texture-paper-marble': 'Textures', 'abstract-gradient': 'Backgrounds', 'travel-landscape': 'Travel', 'drinks-coffee': 'Coffee',
    pets: 'Pets', wedding: 'Wedding', 'kids-family': 'Family', interiors: 'Interiors', 'wellness-fitness': 'Fitness',
    'events-celebration': 'Celebration', 'seasonal-holiday': 'Holidays', fashion: 'Fashion', 'luxury-backdrop': 'Luxury',
    architecture: 'Architecture', 'real-estate': 'Homes', automotive: 'Cars', education: 'Education', 'portrait-business': 'Portraits',
    'product-beauty': 'Beauty', 'product-tech': 'Tech', 'product-luxury': 'Products'
  };
  var FIRST = ['nature-botanical', 'portrait-lifestyle', 'food', 'business-office', 'texture-paper-marble', 'abstract-gradient'];
  function chipName(cat) { return SHORT[cat.id] || cat.name; }

  /* ---------- What a click, a drop or a menu does ---------- */
  /* The selected frame or photo slot a photo should fill: a masked photo, a collage slot, a grid cell. */
  function slotTarget(c) {
    var l = c && c.S && c.S.project && c.one ? c.one() : null;
    if (!l || l.locked) return null;
    if (l.type === 'image') return c.frameTarget ? c.frameTarget() : null;   /* (le-studio.js: never a picture that fills the page) */
    if (l.type === 'shape' && l.name === 'Photo cell') return l;
    return null;
  }
  function selectedPhoto(c) { var l = c && c.S && c.S.project && c.one ? c.one() : null; return l && l.type === 'image' && !l.locked ? l : null; }
  /* A photo of this device in memory (it may be in the library but not yet in this design). → Promise<{ id }> */
  function ensure(c, a) {
    if (c.mem[a.id]) return Promise.resolve({ id: a.id });
    return LE.project.getAsset(a.id).then(function (blob) {
      if (!blob) throw new Error('That photo is no longer on this device.');
      return c.ingest(new File([blob], a.name || 'photo', { type: blob.type || 'image/png' }));
    });
  }
  /* Either kind as an asset of this design. → Promise<{ id } | null> */
  function asset(c, it, kind) {
    if (kind === 'mine') return ensure(c, it);
    if (kind === 'folder') return F() ? F().asset(c, it) : Promise.reject(new Error('Folders are still loading. Try again.'));
    return S().use('pick', it, c);
  }
  function fail(c) { return function (err) { if (!err || !err.cancelled) c.toast((err && err.message) || 'Could not add that photo.'); return null; }; }
  function fill(c, layer, id) {
    var l = c.L(layer.id), m = c.mem[id];
    if (!l || !m) return null;
    if (l.type === 'image') {
      c.patch(l.id, { src: id, crop: c.coverCrop(m.canvas.width, m.canvas.height, null, l.w, l.h, null) });
      if (l.id === c.S.baseId && c.studio) c.studio().baseRegion = { x: 0, y: 0, w: 1, h: 1 };
      c.addedToast('Photo placed in the frame');
      return l.id;
    }
    /* A grid cell: the drop hooks (le-studio-tools.js) put the photo in its place. */
    if (!c.fire('drop', { at: { x: l.x + l.w / 2, y: l.y + l.h / 2 }, asset: id, files: [] })) return place(c, id);
    return l.id;
  }
  function place(c, id, at) {
    var nid = c.placeImage(id, at || null);
    if (nid && c.scene.select) c.scene.select([nid]);
    if (c.markDirty) c.markDirty();
    if (nid && c.inView) c.inView(nid);
    return nid;
  }
  /* One click: fill the selected frame, else add to the page (or open as a new design when none is open). */
  function pick(c, it, kind) {
    var slot = slotTarget(c);
    if (slot) return asset(c, it, kind).then(function (m) { return m ? fill(c, slot, m.id) : null; }, fail(c));
    if (kind === 'stock') return S().use('add', it, c);
    if (!c.S.project && kind === 'folder') return F().file(it).then(function (f) { return c.newFromPhoto(f); }).catch(fail(c));
    if (!c.S.project) return LE.project.getAsset(it.id).then(function (blob) { return c.newFromPhoto(new File([blob], it.name || 'photo', { type: blob.type || 'image/png' })); }).catch(fail(c));
    return asset(c, it, kind).then(function (m) {
      var nid = place(c, m.id);
      /* The panel stays on Photos (more may follow). */
      if (nid) c.addedToast('Photo added');
      return nid;
    }, fail(c));
  }
  /* Open the Remove background editor on a photo before it is placed; Add to design places it with its cut-out. */
  function pickCut(c, it, kind) {
    return asset(c, it, kind).then(function (m) {
      if (!m) return null;
      var M = LE.modules;
      return (window.LEStudioCutout ? Promise.resolve() : M.need('cutout')).then(function () { return window.LEStudioCutout.editor({ asset: m.id }); });
    }, fail(c));
  }
  /* Add, then open Edit photo on it (the ⋯ menu's "Add and edit"). */
  function pickEdit(c, it, kind) {
    if (kind === 'stock') return S().use('edit', it, c);
    return Promise.resolve(pick(c, it, kind)).then(function (nid) {
      var id = typeof nid === 'string' ? nid : (c.one() && c.one().type === 'image' ? c.one().id : null);
      if (id && c.editPhoto) c.editPhoto(id);
      return id;
    });
  }
  function background(c, it, kind) {
    if (!c.S.project) return pick(c, it, kind);
    if (kind === 'stock') return S().use('background', it, c);
    return asset(c, it, kind).then(function (m) {
      var prev = (c.doc() && c.doc().background) || {};
      c.batch(function () { c.scene.setBackground({ type: 'image', src: m.id, fit: 'cover', color: prev.color || '#ffffff' }); });
      if (c.markDirty) c.markDirty();
      c.toast('Photo set as the page background');
    }, fail(c));
  }
  function replaceSelected(c, it, kind) {
    var l = slotTarget(c) || selectedPhoto(c);
    if (!l) { c.toast('Select a photo or a frame on the page first.'); return Promise.resolve(null); }
    return asset(c, it, kind).then(function (m) { return m ? fill(c, l, m.id) : null; }, fail(c));
  }

  /* ---------- Drag onto the page: placed where it is released, or into the frame under the pointer ---------- */
  (H.drop = H.drop || []).push(function (c, d) {
    if (!d || !d.el || !d.at) return false;
    var x;
    try { x = JSON.parse(d.el); } catch (e) { return false; }
    if (!x || (x.kind !== 'le-stock' && x.kind !== 'le-photo' && x.kind !== 'le-folder')) return false;
    var kind = x.kind === 'le-photo' ? 'mine' : x.kind === 'le-folder' ? 'folder' : 'stock';
    var it = kind === 'mine' ? (typeof x.id === 'string' && /^[\w-]{4,80}$/.test(x.id) ? { id: x.id, name: String(x.name || '').slice(0, 80) } : null)
      : kind === 'folder' ? (F() && F().item(String(x.key || ''))) : (S() && S().item(String(x.key || '')));
    if (!it) return true;
    asset(c, it, kind).then(function (m) {
      if (!m) return;
      if (c.fire('drop', { at: d.at, asset: m.id, files: [] })) return;   /* frames, grid cells, collage slots */
      if (place(c, m.id, d.at)) c.addedToast('Photo added');
    }, fail(c));
    return true;
  });

  /* A photo still being read: a shimmering tile in its place. */
  function waiting(it) {
    var n = div('ph-item is-adding');
    n.setAttribute('role', 'listitem');
    n.setAttribute('data-kind', 'wait');
    n.setAttribute('data-key', 'mine:' + it.id);
    n.setAttribute('aria-busy', 'true');
    n.setAttribute('aria-label', 'Adding ' + it.name);
    n.innerHTML = '<span class="pk-cell"><span class="pk-cell-art"><span class="skel"></span></span></span>';
    return n;
  }
  /* ---------- One photo cell: picture, credit on hover, ⋯ menu, drag ---------- */
  function cell(c, it, kind, list, cls) {
    var Sx = S();
    if (it.pending) return waiting(it);
    var own = kind === 'mine' || kind === 'folder';
    var name = own ? String(it.name || 'Photo').replace(/\.[^.]+$/, '') : (it.alt || 'Photo');
    var credit = kind === 'mine' ? name : kind === 'folder' ? it.path + ' · ' + it.folderName : Sx.credit(it);
    var item = div('ph-item' + (cls ? ' ' + cls : ''));
    item.setAttribute('role', 'listitem');
    item.setAttribute('data-kind', kind);
    item.setAttribute('data-key', kind === 'mine' ? 'mine:' + it.id : it.key);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pk-cell ph-cell';
    b.setAttribute('aria-label', 'Add ' + name + ' to the page' + (own ? '' : '. ' + credit));
    b.title = credit;
    var art = document.createElement('span');
    art.className = 'pk-cell-art';
    var sk = document.createElement('span');
    sk.className = 'skel';
    art.appendChild(sk);
    var img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.loading = kind === 'mine' ? 'eager' : 'lazy';   /* (a photo of this device is already here) */
    img.draggable = false;
    img.referrerPolicy = 'no-referrer';
    img.onload = function () { sk.remove(); };
    img.onerror = function () { sk.remove(); if (kind !== 'mine' && it.local) item.remove(); else item.classList.add('is-broken'); };
    if (kind === 'mine') c.thumbUrl(it.id).then(function (u) { if (u) img.src = u; else img.onerror(); });
    else if (kind === 'folder') F().observe(img, it, function () { sk.remove(); item.remove(); });
    else img.src = Sx.thumbOf(it);
    art.appendChild(img);
    b.appendChild(art);
    var cr = document.createElement('span');
    cr.className = 'ph-credit';
    cr.setAttribute('aria-hidden', 'true');
    cr.textContent = kind === 'mine' ? name : kind === 'folder' ? it.path : (it.local && it.provider === 'justedit' ? 'JustEdit · free' : (it.author || '') + (it.author ? ' · ' : '') + (Sx.credit(it).split(' · ')[1] || ''));
    if (!cr.textContent.trim()) cr.textContent = credit;
    b.appendChild(cr);
    var busy = false;
    b.onclick = function () {
      if (busy) return;
      busy = true; item.classList.add('is-busy');
      Promise.resolve(pick(c, it, kind)).then(function () { busy = false; item.classList.remove('is-busy'); }, function () { busy = false; item.classList.remove('is-busy'); });
    };
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'ph-more';
    more.setAttribute('aria-label', 'More for ' + name);
    more.title = 'More';
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<i aria-hidden="true">' + c.ic('more') + '</i>';
    more.onclick = function (e) { e.stopPropagation(); menu(c, it, kind, more, list); };
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); menu(c, it, kind, more, list); });
    b.draggable = true;
    b.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/x-le-el', JSON.stringify(kind === 'mine' ? { kind: 'le-photo', id: it.id, name: it.name || '' } : { kind: kind === 'folder' ? 'le-folder' : 'le-stock', key: it.key }));
      e.dataTransfer.effectAllowed = 'copy';
      if (img.complete && img.naturalWidth && e.dataTransfer.setDragImage) try { e.dataTransfer.setDragImage(img, 24, 24); } catch (err) {}
    });
    item.appendChild(b);
    item.appendChild(more);
    return item;
  }
  function menu(c, it, kind, anchor, list) {
    var K = pk(), Sx = S();
    if (!K || !K.popover) return;
    var proj = !!c.S.project, slot = slotTarget(c), sel = selectedPhoto(c);
    var rows = [];
    rows.push({ label: proj ? 'Add to page' : 'Open as a new design', icon: c.ic('plus'), onClick: function () { pick(c, it, kind); } });
    if (proj && !slot) rows.push({ label: 'Remove background, then add', icon: c.ic('cutout'), onClick: function () { pickCut(c, it, kind); } });
    if (proj && !slot) rows.push({ label: 'Add and edit', icon: c.ic('adjust'), help: 'stock-lb-edit', onClick: function () { pickEdit(c, it, kind); } });
    if (proj) rows.push({ label: 'Use as background', icon: c.ic('background'), help: 'photos-background', onClick: function () { background(c, it, kind); } });
    if (proj && (slot || sel)) rows.push({ label: slot ? 'Fill the selected frame' : 'Replace the selected photo', icon: c.ic('replace'), onClick: function () { replaceSelected(c, it, kind); } });
    if (kind !== 'mine') {
      rows.push({ sep: true });
      rows.push({ label: 'Preview and quick edit', icon: c.ic('eye'), onClick: function () { Sx.preview(it, c, list); } });
    }
    if (kind === 'stock') {
      var fav = Sx.isFav(it);
      rows.push({ label: fav ? 'Remove from favourites' : 'Add to favourites', icon: c.ic('heart'), onClick: function () { var on = Sx.toggleFav(it); c.toast(on ? 'Added to favourites' : 'Removed from favourites'); } });
    }
    var m = K.menu(rows);
    /* The credit on top: on a phone there is no hover, so this is where the author and licence show. */
    var cr = document.createElement('p');
    cr.className = 'ph-menu-credit';
    cr.textContent = kind === 'mine' ? String(it.name || 'Your photo') : kind === 'folder' ? it.folderName + ' / ' + it.path : Sx.credit(it);
    /* An online photo: the photographer and the library as links (Unsplash and Pexels ask for both; links carry Unsplash's
       utm parameters from le-stock.js). */
    if (kind === 'stock' && !it.local) {
      var meta = (LE.stock && LE.stock.providers ? LE.stock.providers() : []).filter(function (p) { return p.id === it.provider; })[0];
      var links = document.createElement('span');
      links.className = 'ph-menu-links';
      var who = /^https:\/\//.test(it.authorUrl || it.pageUrl || '') ? it.authorUrl || it.pageUrl : '';
      if (who && it.author) { var a1 = document.createElement('a'); a1.href = who; a1.target = '_blank'; a1.rel = 'noopener noreferrer'; a1.textContent = it.author; links.appendChild(a1); }
      if (meta && /^https:\/\//.test(meta.creditUrl || '')) {
        if (links.firstChild) links.appendChild(document.createTextNode(' · '));
        var a2 = document.createElement('a'); a2.href = it.provider === 'unsplash' || !it.pageUrl ? meta.creditUrl : it.pageUrl; a2.target = '_blank'; a2.rel = 'noopener noreferrer'; a2.textContent = it.provider === 'unsplash' || !it.pageUrl ? meta.name : 'View on ' + meta.name;
        links.appendChild(a2);
      }
      if (links.firstChild) { cr.appendChild(document.createElement('br')); cr.appendChild(links); }
    }
    m.insertBefore(cr, m.firstChild);
    var pop = K.popover(anchor, m, { title: 'Photo options' });
    if (pop && pop.el) pop.el.classList.add('ph-pop');
  }
  /* A grid of cells, three or four to a row (the panel kit's columns), arrow keys move between them. */
  /* have: cells already on the page by data-key, used again as they are (their picture does not load twice). */
  function grid(c, host, items, kind, list, have) {
    var g = div('pk-grid ph-grid');
    g.setAttribute('role', 'list');
    g.style.setProperty('--cols', 3);
    items.forEach(function (it) { g.appendChild(cellOf(c, it, kind, list, have)); });
    rove(g);
    host.appendChild(g);
    return g;
  }
  function keyOf(it, kind) { return it.provider === 'folder' || kind !== 'mine' ? it.key : 'mine:' + it.id; }
  function cellOf(c, it, kind, list, have) { return (have && have[keyOf(it, kind)]) || cell(c, it, it.provider === 'folder' ? 'folder' : kind, list); }
  function cellsIn(host) { var m = {}; [].forEach.call(host.querySelectorAll('.ph-item[data-key]'), function (n) { m[n.getAttribute('data-key')] = n; }); return m; }
  /* Brings a grid to these items in place: new ones go in, gone ones come out, the rest are not touched. */
  function tidy(c, g, items, kind) {
    var have = cellsIn(g);
    items.forEach(function (it, i) { var n = cellOf(c, it, kind, null, have); if (g.children[i] !== n) g.insertBefore(n, g.children[i] || null); });
    while (g.children.length > items.length) g.removeChild(g.lastElementChild);
  }
  /* Runs fn (which changes what is above node) without moving node under the finger. */
  function still(c, node, fn) {
    var sc = c.E && c.E.panelBody, on = sc && sc.contains(node) && sc.scrollTop > 0;
    var t = on ? node.getBoundingClientRect().top : 0;
    fn();
    if (!on) return;
    var by = node.getBoundingClientRect().top - t;
    if (Math.abs(by) > 1) sc.scrollTop += by;
  }
  function rove(g) {
    g.addEventListener('keydown', function (e) {
      if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key) || !e.target.classList.contains('ph-cell')) return;
      var all = [].slice.call(g.querySelectorAll('.ph-cell')), i = all.indexOf(e.target);
      var cols = 1;
      for (var k = 1; k < all.length; k++) { if (all[k].offsetTop !== all[0].offsetTop) break; cols++; }
      var j = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols }[e.key];
      if (j < 0 || j >= all.length) return;
      e.preventDefault();
      all[j].focus();
    });
  }
  function skeletons(host, n) {
    var g = div('pk-grid ph-grid is-wait');
    g.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < n; i++) { var s = div('ph-item'); s.innerHTML = '<span class="pk-cell"><span class="pk-cell-art"><span class="skel"></span></span></span>'; g.appendChild(s); }
    host.appendChild(g);
    return g;
  }
  function cols(node) { var w = node && node.clientWidth; return w >= 440 ? 4 : 3; }

  /* ---------- This device's photos ---------- */
  function minePhotos(c) {
    var inDesign = c.S.project ? Object.keys(c.S.project.assets || {}).filter(function (id) { return !/^background-/.test((c.S.project.assets[id] || {}).name || ''); }) : [];
    return LE.project.assets().then(function (list) {
      list = (list || []).filter(function (a) { return a && a.id && !/^background-removal-mask/.test(a.name || ''); });
      var a = list.filter(function (x) { return inDesign.indexOf(x.id) >= 0; }).map(function (x) { x.inDesign = true; return x; });
      var b = list.filter(function (x) { return inDesign.indexOf(x.id) < 0; });
      /* photos still being read come first, the latest picked first of all: where they will be once they are in */
      var w = (c.adding ? c.adding() : []).reverse().map(function (x) { return { id: x.id, name: x.name, pending: true }; });
      return w.concat(a, b);
    }).catch(function () { return []; });
  }
  function words(s) { return String(s || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').split(/[^a-z0-9À-ɏ]+/).filter(Boolean); }
  function nameMatch(a, q) {
    var t = words(q);
    if (!t.length) return true;
    var hay = words(a.name).join(' ');
    return t.every(function (w) { return hay.indexOf(w) >= 0; });
  }

  /* ---------- Online libraries: what each is doing, in plain words ---------- */
  var SLOW_MS = 4000;
  function libName(id) {
    var list = LE.stock && LE.stock.providers ? LE.stock.providers() : [];
    var p = list.filter(function (x) { return x.id === id; })[0];
    return p ? p.name : id.charAt(0).toUpperCase() + id.slice(1);
  }
  function andList(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; }
  function backIn(secs) {
    secs = Math.max(1, Math.round(Number(secs) || 60));
    if (secs < 60) return 'in about ' + secs + ' s';
    var m = Math.ceil(secs / 60);
    return m < 60 ? 'in about ' + m + ' min' : 'in about ' + Math.ceil(m / 60) + ' h';
  }
  /* The words for a library's state come from the gallery (LEStudioStock.say), so the panel, See all and the large gallery
     say the same thing; these are the fallbacks if it is not loaded. */
  function say(k) {
    var Sx = window.LEStudioStock, s = Sx && Sx.say;
    if (s && s[k]) return s[k];
    return {
      searching: function (l) { return 'Searching ' + andList(l) + '…'; },
      slow: function (l) { return andList(l) + (l.length > 1 ? ' are slow right now. Their photos will join here.' : ' is slow right now. Its photos will join here.'); },
      failed: function (n) { return n + ' could not be reached.'; },
      timeout: function (n) { return n + ' took too long to answer.'; },
      key: function (n) { return n + ' did not accept the saved key.'; },
      rest: function (n, secs) { return n + ' needs a short rest after many searches. Back ' + backIn(secs) + '.'; },
      offline: function (n) { return 'You are offline, so ' + n + ' is skipped.'; },
      budget: function (left) { return 'Openverse allows 200 searches a day without an account; ' + (left > 0 ? left + ' left today' : 'none left today') + '. Connect for faster searches and higher limits.'; },
      minute: function (secs) { return 'Openverse allows 20 searches a minute without an account. Back ' + backIn(secs) + '. Connect for higher limits.'; },
      nudge: function () { return 'Tip: a free Openverse account makes its searches faster, with higher limits.'; }
    }[k];
  }
  /* lib: { id: { s: 'busy' | 'slow' | 'done' | 'failed' | 'timeout' | 'key' | 'rest', left } }. retry(id) asks that one
     library again (the others' photos stay where they are). The line is redrawn only when its words change, a line that
     stays keeps its node, and a pressed Try again hands focus to the line that says what happens now. */
  function libStatus(host, lib, retry, q) {
    var box = div('ph-online');
    box.setAttribute('data-q', q || '');
    box.setAttribute('role', 'status');
    box.tabIndex = -1;
    var rest = {}, refused = [], lines = [], hidden = false;
    function add(text, label, fn, state, id) {
      var p = document.createElement('p');
      p.className = 'ph-note ph-libnote';
      p.setAttribute('data-state', state);
      if (id) p.setAttribute('data-provider', id);
      if (state === 'busy' || state === 'slow') { var i = document.createElement('i'); i.className = 'ph-spin'; i.setAttribute('aria-hidden', 'true'); p.appendChild(i); }
      var t = document.createElement('span');
      t.className = 'ph-libtext';
      t.textContent = text;
      p.appendChild(t);
      if (label) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'pk-link'; b.textContent = label;
        b.onclick = fn;
        p.appendChild(b);
      }
      lines.push(p);
    }
    function again(id) {
      return function () {
        var had = document.activeElement, scope = box.closest('.ph-results') || document;
        if (LE.stock && LE.stock.clear) LE.stock.clear(id);
        retry(id);
        if (had && !had.isConnected) {
          var to = box.isConnected ? box : scope.querySelector('.ph-online') || (scope.parentNode || document).querySelector('input[type="search"]');
          if (to) try { to.focus({ preventScroll: true }); } catch (e) {}
        }
      };
    }
    function fixKey(id) { return function () { var Sx = window.LEStudioStock; if (Sx && Sx.connect) Sx.connect(id); }; }
    function budget() { var B = LE.stock && LE.stock.budget ? LE.stock.budget() : null; return B && B.anonymous ? B : null; }
    function budgetRest() { return !!(LE.stock && LE.stock.coolingBy && LE.stock.coolingBy('openverse') === 'budget'); }
    /* Shown with the first slow anonymous Openverse search of this tab (sessionStorage le-ov-nudge, shared with the gallery). */
    function nudgeOk() {
      if (!budget()) return false;
      var n = {}, k = String(q0() || '').toLowerCase();
      try { n = JSON.parse(sessionStorage.getItem('le-ov-nudge') || '{}') || {}; } catch (e) {}
      if (n.off || (n.q && n.q !== k)) return false;
      if (!n.q) { try { sessionStorage.setItem('le-ov-nudge', JSON.stringify({ q: k })); } catch (e) {} }
      return true;
    }
    function q0() { return box.getAttribute('data-q') || ''; }
    function left(id, secs) { return (LE.stock && LE.stock.cooldown && LE.stock.cooldown(id)) || secs || 60; }
    var out = {
      paint: function () {
        lines = [];
        var busy = [], slow = [];
        Object.keys(lib).forEach(function (id) {
          var x = lib[id], n = libName(id);
          if (x.s === 'busy') busy.push(n);
          else if (x.s === 'slow') slow.push(n);
          else if (x.s === 'failed') add(say('failed')(n), 'Try again', again(id), 'error', id);
          else if (x.s === 'timeout') add(say('timeout')(n), 'Try again', again(id), 'error', id);
          else if (x.s === 'key') add(say('key')(n), 'Fix key', fixKey(id), 'key', id);
          else if (x.s === 'rest' && id === 'openverse' && (x.budget || budgetRest())) add(x.budget === 'minute' || (budget() && budget().day.left > 0) ? say('minute')(left(id, x.left)) : say('budget')(0), 'Connect', fixKey(id), 'budget', id);
          else if (x.s === 'rest') add(say('rest')(n, left(id, x.left)), 'Try now', again(id), 'rest', id);
          else if (x.s === 'offline') add(say('offline')(n), null, null, 'offline', id);
        });
        Object.keys(rest).forEach(function (id) {
          if (lib[id]) return;
          if (id === 'openverse' && budgetRest()) add(budget() && budget().day.left > 0 ? say('minute')(left(id, rest[id])) : say('budget')(0), 'Connect', fixKey(id), 'budget', id);
          else add(say('rest')(libName(id), left(id, rest[id])), 'Try now', again(id), 'rest', id);
        });
        /* Close to the day's limit without an account: how many are left, and Connect. */
        var B = (lib.openverse || rest.openverse) ? budget() : null;
        if (B && B.near && !B.out && !lines.some(function (l) { return l.getAttribute('data-state') === 'budget'; })) add(say('budget')(B.day.left), 'Connect', fixKey('openverse'), 'near', 'openverse');
        refused.forEach(function (id) {
          if (!lib[id]) add(say('key')(libName(id)), 'Fix key', fixKey(id), 'key', id);
        });
        if (slow.length) add(say('slow')(slow), null, null, 'slow');
        if (lib.openverse && lib.openverse.s === 'slow' && !hidden && nudgeOk()) {
          add(say('nudge')(), 'Connect Openverse (free)', fixKey('openverse'), 'nudge', 'openverse');
          var nl = lines[lines.length - 1], x = document.createElement('button');
          x.type = 'button'; x.className = 'pk-link ph-nudge-x'; x.setAttribute('aria-label', 'Hide this tip'); x.textContent = '×';
          x.onclick = function () { try { sessionStorage.setItem('le-ov-nudge', JSON.stringify({ off: 1 })); } catch (e) {} hidden = true; out.paint(); try { box.focus({ preventScroll: true }); } catch (e2) {} };
          nl.appendChild(x);
        }
        if (busy.length) add(say('searching')(busy), null, null, 'busy');
        /* keep what did not change (its node, and focus on its button); swap in only what did */
        var old = [].slice.call(box.children);
        lines = lines.map(function (n) {
          n._sig = n.outerHTML;
          var same = old.filter(function (o) { return o._sig === n._sig; })[0];
          return same || n;
        });
        lines.forEach(function (n, i) { if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null); });
        while (box.children.length > lines.length) box.removeChild(box.lastElementChild);
        if (!box.firstChild) { if (box.parentNode) box.remove(); }
        else if (!box.parentNode) host.appendChild(box);
      },
      /* r: findOnline's answer: .resting { id: seconds }, .refused [id] (libraries left out of this search) */
      extra: function (r) { rest = (r && r.resting) || {}; refused = (r && r.refused) || []; out.paint(); }
    };
    out.paint();
    return out;
  }

  /* ---------- The grouped results (the panel's root, and Elements › Photos) ----------
     view = { c, host, q(), chip(), chipName(), onMore(kind), field } */
  function results(view) {
    var c = view.c;
    var root = div('ph-results');
    view.host.appendChild(root);
    var mineW = div('ph-group'), freeW = div('ph-group'), emptyW = div('ph-empty');
    mineW.setAttribute('data-group', 'mine');
    freeW.setAttribute('data-group', 'free');
    root.appendChild(mineW); root.appendChild(freeW); root.appendChild(emptyW);
    var gen = 0, counts = {}, mineSig = '', fresh = {};   /* fresh: added while this search is on the page, shown whatever the words */
    function settle() {
      emptyW.textContent = '';
      var q = view.q();
      if (!q || counts.mine !== 0 || counts.free !== 0) return;
      pk().empty(emptyW, { q: q, text: 'Try a simpler word, or one of these.', suggest: S().suggestions(3), onSuggest: function (w) { if (view.field) view.field.set(w); } });
    }
    function drawMine(force) {
      var my = gen;
      return minePhotos(c).then(function (list) {
        if (my !== gen || !root.isConnected) return;
        var q = view.q(), chip = view.chip();
        var hits = list.filter(function (a) { return a.pending || fresh[a.id] || (nameMatch(a, q) && (!chip || nameMatch(a, view.chipName()))); });
        /* Photos from your folders follow this device's photos, found by file and folder names. */
        var fh = F() ? F().search((q + ' ' + (chip ? view.chipName() : '')).trim()) : [];
        var n = cols(view.host) * 2;
        var sig = q + '|' + chip + '|' + hits.map(function (a) { return a.id; }).join(',') + '|' + fh.length + ':' + fh.slice(0, n).map(function (a) { return a.key; }).join(',');
        if (!force && sig === mineSig) return;
        mineSig = sig;
        var total = hits.length + fh.length, items = hits.concat(fh).slice(0, n);
        counts.mine = total;
        /* Already on the page: only what changed is drawn (the panel is not built again, nothing moves under the finger). */
        var g0 = mineW.querySelector('.ph-grid'), all0 = mineW.querySelector('.pk-more');
        if (!force && g0 && total && !!all0 === total > n) {
          still(c, freeW, function () { tidy(c, g0, items, 'mine'); });
          if (all0) all0.textContent = 'All ' + total.toLocaleString();
          settle();
          return;
        }
        var have = cellsIn(mineW);
        if (!force) { still(c, freeW, function () { build(have); }); return; }
        build(null);
        function build(have) {
        mineW.textContent = '';
        if (!total) { settle(); return; }
        var body = pk().section(mineW, { title: 'Your photos', count: total, help: 'photos-yours', more: total > n ? function () { view.onMore('mine'); } : null });
        var inD = hits.filter(function (a) { return a.inDesign; }).length;
        if (inD && inD < hits.length && !q) body.parentNode.setAttribute('data-in-design', String(inD));
        grid(c, body, items, 'mine', null, have);
        settle();
        }
      });
    }
    function drawFree() {
      var my = gen;
      var q = view.q(), chip = view.chip();
      var n = cols(view.host) * 4;
      freeW.textContent = '';
      var wait = skeletons(freeW, n);
      if (!S()) return Promise.resolve();
      return S().find(q, { cat: chip, limit: n }).then(function (r) {
        if (my !== gen || !root.isConnected) return;
        wait.remove();
        var shown = r.items.slice();
        var body = pk().section(freeW, { title: 'Free photos', count: r.total, help: 'photos-free', desc: chip ? view.chipName() + ' collection' : '', more: function () { view.onMore('free'); }, moreLabel: r.total ? null : 'See all' });
        /* "All N" counts what See all can show: our collection's matches, then each online library's own count as it answers,
           with "+" while one is still looking. A library that could not answer adds none, so the number drops again. */
        var allBtn = body.parentNode && body.parentNode.querySelector('.pk-more'), libN = {};
        var allLabel = function (looking) {
          if (!allBtn) return;
          var n = r.total;
          Object.keys(libN).forEach(function (id) { n += libN[id]; });
          var t = n ? 'All ' + n.toLocaleString() + (looking ? '+' : '') : 'See all';
          if (allBtn.textContent !== t) allBtn.textContent = t;
          allBtn.setAttribute('data-n', String(n));
          if (looking) allBtn.setAttribute('data-looking', 'true'); else allBtn.removeAttribute('data-looking');
        };
        if (r.fix && q && r.fix.toLowerCase() !== q.toLowerCase()) {
          var dym = document.createElement('p');
          dym.className = 'ph-note ph-dym';
          dym.appendChild(document.createTextNode('Did you mean '));
          var fb = document.createElement('button');
          fb.type = 'button'; fb.className = 'pk-link'; fb.textContent = r.fix;
          fb.onclick = function () { if (view.field) view.field.set(r.fix); };
          dym.appendChild(fb);
          dym.appendChild(document.createTextNode('?'));
          body.appendChild(dym);
        }
        var g = grid(c, body, shown, 'stock', shown);
        counts.free = shown.length;
        /* Online libraries: only for a typed search, after a short pause, below our own photos (one search, one group). */
        /* Never asked yet: one inline offer (what is sent, to whom); nothing is sent until Search online is pressed. */
        if (q && !chip && S().consent() === '' && S().askable()) {
          var line0 = S().setupLine(body, c);
          body.insertBefore(line0, g);   /* above the photos, where it is seen */
          freeW.hidden = false;
          settle();
          return;
        }
        var on = q && !chip ? S().online() : [];
        if (!on.length) {
          freeW.hidden = !shown.length;
          settle();
          /* A library left out only because it is resting is still named, with when it is back. */
          if (q && !chip && S().consent() === 'allow') S().findOnline(q).then(function (r) {
            if (my !== gen || !root.isConnected || !(Object.keys(r.resting || {}).length || (r.refused || []).length)) return;
            freeW.hidden = false;
            libStatus(body, {}, draw, q).extra(r);
          });
          return;
        }
        freeW.hidden = false;
        /* One line per library that is not simply done: looking, slow (after a few seconds), could not answer (Try again),
           key refused (Fix key) or resting (with when it is back). The line goes once every library has answered. */
        var lib = {};
        on.forEach(function (id) { lib[id] = { s: 'busy' }; });
        /* Try again asks only the library that failed; the photos already here stay. */
        var looking = function () { return on.some(function (id) { return lib[id].s === 'busy' || lib[id].s === 'slow'; }); };
        allLabel(true);
        var line = libStatus(body, lib, function (id) {
          if (my !== gen || !root.isConnected || !lib[id]) { draw(); return; }
          lib[id] = { s: 'busy' };
          delete libN[id];
          allLabel(true);
          line.paint();
          room = Math.max(room, cols(view.host));   /* its photos get a row of their own, even if the others filled theirs */
          ask([id]);
        }, q);
        if (!shown.length) counts.free = null;
        /* Each library's photos show as soon as it answers (a slow Openverse never holds back Pixabay); up to two rows in all. */
        var room = cols(view.host) * 2, added = {}, from = {};
        /* Where the online photos come from, said wherever they show (Pixabay and Pexels ask for it; Openverse asks to be
           named as the source, and that it does not endorse JustEdit). */
        var src = document.createElement('p');
        src.className = 'ph-source';
        var credits = function () {
          var list = (LE.stock && LE.stock.providers ? LE.stock.providers() : []).filter(function (p) { return from[p.id] && /^https:\/\//.test(p.creditUrl || ''); });
          src.textContent = '';
          list.forEach(function (p, i) {
            if (i) src.appendChild(document.createTextNode(' · '));
            var a = document.createElement('a');
            a.href = p.creditUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = p.creditText;
            src.appendChild(a);
          });
          var ov = list.filter(function (p) { return p.id === 'openverse' && p.disclaimer; })[0];
          if (ov) { var d = document.createElement('span'); d.className = 'ph-source-note'; d.textContent = ' ' + ov.disclaimer; src.appendChild(d); }
          if (list.length && !src.parentNode) body.appendChild(src);
        };
        var addOnline = function (items) {
          items.forEach(function (it) {
            if (!it || added[it.key] || room <= 0) return;
            added[it.key] = 1; room--;
            from[it.provider] = 1;
            shown.push(it); g.appendChild(cell(c, it, 'stock', shown));
          });
          if (shown.length) { counts.free = shown.length; freeW.hidden = false; }
          credits();
        };
        /* "No photos" only once every library has answered with none; never while one is slow or could not answer. */
        var finish = function () {
          if (my !== gen || !root.isConnected) return;
          line.paint();
          allLabel(looking());
          if (!shown.length) {
            var done = on.every(function (id) { return lib[id].s === 'done'; });
            counts.free = done ? 0 : null;
            freeW.hidden = done;
          }
          settle();
        };
        /* (no page is fetched ahead for See all: it shows the pages already answered, and asks for more only as you scroll) */
        /* only: the libraries to ask (all of them, or the one Try again names) */
        var ask = function (only) {
          var ids = only || on, now = Date.now(), from = now;
          /* A request another view already started (See all, the gallery): "slow" counts from when it started. */
          ids.forEach(function (id) { var t = S().started ? S().started(q, id) : 0; if (t > 1 && t < from) from = t; });
          var slowAt = setTimeout(function () { ids.forEach(function (id) { if (lib[id] && lib[id].s === 'busy') lib[id].s = 'slow'; }); if (my === gen && root.isConnected) line.paint(); }, Math.max(0, from + SLOW_MS - now));
          S().findOnline(q, {
            only: only || null,
            onEach: function (items, id, res) {
              if (my !== gen || !root.isConnected) return;
              lib[id] = { s: 'done' };
              libN[id] = Math.max(Number(res && res.total) || 0, (items || []).length);
              addOnline(items, id);
              finish();
            },
            onFail: function (err, id) {
              if (my !== gen || !root.isConnected) return;
              delete libN[id];
              lib[id] = { s: err && err.offline ? 'offline' : err && err.status === 401 ? 'key' : err && err.status === 429 ? 'rest' : err && err.timeout ? 'timeout' : 'failed', left: err && err.retryAfter, budget: err && err.budget };
              finish();
            }
          }).then(function (res) {
            if (my !== gen || !root.isConnected) return;
            if (!ids.some(function (id) { return lib[id] && (lib[id].s === 'busy' || lib[id].s === 'slow'); })) clearTimeout(slowAt);
            addOnline(res.items);
            line.extra(res);
            finish();
          });
        };
        setTimeout(function () {
          if (my !== gen || !root.isConnected) return;
          ask(null);
        }, S().cached && S().cached(q) ? 0 : 330);   /* the typing pause (330 ms here plus the search box's own 120 ms), unless every library already answered this */
      });
    }
    function draw() {
      gen++;
      fresh = {};
      counts = {};
      mineSig = '';
      emptyW.textContent = '';
      freeW.hidden = false;
      drawMine(true);
      drawFree();
    }
    /* A folder was added, read, allowed or removed: Your photos is drawn again (only when what it shows changed). */
    var foT = 0;
    function onFolders() {
      if (!root.isConnected) { window.removeEventListener('le-folders', onFolders); return; }
      clearTimeout(foT);
      foT = setTimeout(function () { if (root.isConnected) drawMine(false); }, 120);
    }
    winOn('le-folders', onFolders, root);
    /* A photo was added, deleted or is being read, by any route: the same, at once. */
    var phT = 0;
    function onPhotos(e) {
      if (!root.isConnected) { window.removeEventListener('le-photos', onPhotos); return; }
      if (e.detail && e.detail.id) fresh[e.detail.id] = 1;
      clearTimeout(phT);
      phT = setTimeout(function () { if (root.isConnected) drawMine(false); }, 50);
    }
    winOn('le-photos', onPhotos, root);
    draw();
    return { draw: draw, mine: function () { return drawMine(false); }, node: root };
  }

  /* ---------- Add photos and the drop zone (always at the top) ---------- */
  function dropZone(c, host) {
    var touch = c.coarse && c.coarse();
    var z = div('ph-drop');
    z.setAttribute('data-le-help', 'photos-drop');
    z.setAttribute('data-le-help-at', 'none');
    var folder = canFolders();
    z.innerHTML = '<button type="button" class="btn btn-secondary ph-add" data-le-help="uploads.add" data-le-help-at="none">' + c.ic('uploads') + '<span>Add photos</span></button>' +
      (folder ? '<button type="button" class="btn btn-secondary ph-addfolder" data-le-help="photos-folders" data-le-help-at="none">' + FOLDER_IC + '<span>Add folder</span></button>' : '') +
      (touch ? '' : '<span class="ph-drop-t">' + c.esc(folder ? 'or drop photos here, or paste with Ctrl V' : 'or drop them here, or paste with Ctrl V') + '</span>');
    if (folder) z.classList.add('has-folder');
    z.querySelector('.ph-add').onclick = function () { c.pickFiles('add'); };
    var fb = z.querySelector('.ph-addfolder');
    if (fb) {
      /* The folder chooser needs the click itself, so the module is fetched as the pointer comes near. */
      var warm = function () { withFolders(function () {}); };
      fb.addEventListener('pointerenter', warm);
      fb.addEventListener('focus', warm);
      fb.addEventListener('touchstart', warm, { passive: true });
      fb.onclick = function () { withFolders(function (Fo) { Fo.add(c); }); };
    }
    var depth = 0;
    function files(e) { var t = e.dataTransfer && [].slice.call(e.dataTransfer.types || []); return t && t.indexOf('Files') >= 0; }
    z.addEventListener('dragenter', function (e) { if (!files(e)) return; e.preventDefault(); depth++; z.classList.add('is-over'); });
    z.addEventListener('dragover', function (e) { if (!files(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    z.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) z.classList.remove('is-over'); });
    z.addEventListener('drop', function (e) {
      if (!files(e)) return;
      e.preventDefault();
      depth = 0; z.classList.remove('is-over');
      var list = [].slice.call(e.dataTransfer.files || []);
      if (list.length) c.addFiles(list);
    });
    host.appendChild(z);
    /* Folders that need a click (access after a restart) or are being read: one line each, under the buttons. */
    var fo = div('ph-folders');
    host.appendChild(fo);
    function notes() {
      if (!fo.isConnected) { window.removeEventListener('le-folders', notes); return; }
      if (F()) F().notices(c, fo);
    }
    winOn('le-folders', notes, fo);
    if (F()) F().notices(c, fo);
    else if (hasFolders()) withFolders(function () {});
    return z;
  }
  var FOLDER_IC = '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/></svg>';

  /* ---------- See all pages (LE.pk.drill, Back returns to the same place) ---------- */
  /* back(q): the panel takes the search as it is now (it may have changed here or in the large gallery). The words and
     filters stay shared; only the collection chosen for this page is left behind. */
  function seeAllFree(c, body, q, cat, label, back) {
    var Sx = S(), po = c.S.panelOpts || {};
    if (!Sx) return null;
    var local = !!cat;
    return pk().drill(body, {
      id: 'free', title: cat ? label : 'Free photos',
      search: { placeholder: cat ? 'Search ' + label.toLowerCase() : 'Search free photos', label: cat ? 'Search ' + label : 'Search free photos', help: 'stock-search', value: q || '',
        onInput: function (v) { Sx.set({ q: v, cat: cat || '', view: 'browse', src: local ? 'local' : 'all' }); } },
      onBack: function () {
        if (po.tab === 'stock') po.tab = 'device';
        var now = Sx.shared ? Sx.shared().q : '';
        Sx.set({ cat: '', view: 'browse', src: 'all' });
        if (back) back(now);
      },
      render: function (page) {
        Sx.set({ q: q || '', cat: cat || '', view: 'browse', src: local ? 'local' : 'all', people: '' });
        var w = div('ph-gallery');
        page.appendChild(w);
        Sx.render(c, w, { mode: 'add', search: false, cats: !cat, sources: !local });
        /* The words changed in the large gallery: this page's own box shows them too. */
        listen(page, function (kind, d) {
          var inp = kind === 'search' ? page.querySelector('input[type="search"]') : null;
          if (inp && inp !== document.activeElement && inp.value !== (d.q || '')) { inp.value = d.q || ''; if (inp.parentElement) inp.parentElement.classList.toggle('has-value', !!inp.value); }
        });
      }
    });
  }
  /* Your photos › See all: Your folders (each with its count, Read again, Remove), this device's photos, then each folder,
     paged. A folder event redraws the folder rows; the photos only when what they show changed (a folder's list, the
     search), and then the pages already loaded and the scroll stay. */
  function seeAllMine(c, body, q) {
    var host = null, cur = q || '', mgr = null, photosHost = null, sig = '', pages = {};
    var onF = function () {
      if (!host || !host.isConnected) { window.removeEventListener('le-folders', onF); return; }
      clearTimeout(onF.t);
      onF.t = setTimeout(function () { paint(cur, true); }, 150);
    };
    winOn('le-folders', onF, null, function () { return host; });
    var onP = function () {
      if (!host || !host.isConnected) { window.removeEventListener('le-photos', onP); return; }
      clearTimeout(onP.t);
      onP.t = setTimeout(function () { paint(cur, true); }, 50);
    };
    winOn('le-photos', onP, null, function () { return host; });
    return pk().drill(body, {
      id: 'mine', title: 'Your photos',
      search: { placeholder: 'Search your photos and folders', label: 'Search your photos and folders', value: q || '', onInput: function (v) { cur = v; pages = {}; paint(v); } },
      render: function (page) { host = div('ph-mine-all'); page.appendChild(host); mgr = div('ph-mine-folders'); photosHost = div('ph-mine-photos'); host.appendChild(mgr); host.appendChild(photosHost); paint(q || ''); }
    });
    function folderRows() {
      var fl = F() ? F().list() : [];
      /* Focus on a folder's action stays on it (or the next folder's) after the rows are drawn again. */
      var a = document.activeElement, had = a && mgr.contains(a) ? a.getAttribute('aria-label') || (a.classList.contains('fo-add') ? 'add' : '') : '';
      var rowsBefore = had ? [].slice.call(mgr.querySelectorAll('.fo-row')) : [], at = had ? rowsBefore.indexOf(a.closest('.fo-row')) : -1;
      mgr.textContent = '';
      if (F() && (fl.length || canFolders())) F().manage(c, pk().section(mgr, { title: 'Your folders', count: fl.length || null, help: 'photos-folders' }));
      if (!had) return fl;
      var n = had === 'add' ? mgr.querySelector('.fo-add') : mgr.querySelector('[aria-label="' + (window.CSS && CSS.escape ? CSS.escape(had) : had) + '"]');
      if (!n) { var rows = mgr.querySelectorAll('.fo-row .fo-refresh'); n = at >= 0 && rows.length ? rows[Math.min(at, rows.length - 1)] : mgr.querySelector('.fo-add'); }
      if (n) try { n.focus({ preventScroll: true }); } catch (e) {}
      return fl;
    }
    function paint(v, keep) {
      if (!host) return;
      minePhotos(c).then(function (list) {
        if (!host.isConnected) return;
        var fl = folderRows();
        var hits = list.filter(function (a) { return a.pending || nameMatch(a, v); });
        var next = v + '|' + hits.map(function (a) { return a.id + (a.inDesign ? '*' : ''); }).join(',') + '|' + fl.map(function (f) { return f.id + ':' + f.ver + ':' + (f.state === 'ready' || f.state === 'scanning' ? 'r' : f.state); }).join(',');
        if (keep && next === sig) return;
        sig = next;
        var y = keep ? body.scrollTop : 0, have = keep ? cellsIn(photosHost) : null, foc = keep && photosHost.contains(document.activeElement) ? document.activeElement : null;
        var mark = null;
        if (y) for (var k in have) { var mt = have[k].getBoundingClientRect().top; if (mt >= body.getBoundingClientRect().top) { mark = { key: k, top: mt }; break; } }
        photosHost.textContent = '';
        var byF = fl.map(function (f) { return { f: f, items: F().items(f.id, v) }; }).filter(function (x) { return x.items.length; });
        if (!hits.length && !byF.length) { pk().empty(photosHost, v ? { q: v } : { title: 'No photos yet', text: 'Photos you add stay on this device and show up here to use again.' }); return; }
        var inD = hits.filter(function (a) { return a.inDesign || a.pending; }), rest = hits.filter(function (a) { return !a.inDesign && !a.pending; });
        if (inD.length) grid(c, pk().section(photosHost, { title: 'In this design', count: inD.length, help: 'uploads.indesign' }), inD, 'mine', null, have);
        if (rest.length) grid(c, pk().section(photosHost, { title: inD.length ? 'Your other photos' : 'On this device', count: rest.length, help: 'uploads.all' }), rest.slice(0, 300), 'mine', null, have);
        byF.forEach(function (x) {
          var sec = pk().section(photosHost, { title: x.f.name, count: x.items.length, desc: x.f.session ? 'From your folder, for this tab only' : 'From your folder' });
          if (sec.parentNode) sec.parentNode.setAttribute('data-folder', x.f.id);
          paged(c, sec, x.items, { root: body, at: pages[x.f.id], onPage: function (n) { pages[x.f.id] = n; } });
        });
        if (keep) body.scrollTop = y;
        var at = mark && cellsIn(photosHost)[mark.key];   /* the picture under the finger stays there */
        if (at) body.scrollTop += at.getBoundingClientRect().top - mark.top;
        if (foc && foc.isConnected) try { foc.focus({ preventScroll: true }); } catch (e) {}
      });
    }
  }
  /* A long list (a folder of thousands): 60 at a time, the next 60 as the end comes near (inside the scrolling panel).
     o: { root, at (how many to show at first), onPage(n) } */
  function paged(c, host, items, o) {
    o = o || {};
    var at = Math.min(items.length, Math.max(60, o.at || 0));
    var g = grid(c, host, items.slice(0, at), 'folder', null);
    if (items.length <= at) return g;
    var s = div('ph-sentinel');
    host.appendChild(s);
    var io = null;
    var more = function () {
      var next = items.slice(at, at + 60);
      at += next.length;
      if (o.onPage) o.onPage(at);
      next.forEach(function (it) { g.appendChild(cell(c, it, 'folder', null)); });
      if (at >= items.length) { if (io) io.disconnect(); s.remove(); }
    };
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (en) {
        if (!s.isConnected) { io.disconnect(); return; }
        if (en.some(function (x) { return x.isIntersecting; })) more();
      }, { root: o.root && o.root.contains(host) ? o.root : null, rootMargin: '0px 0px 500px 0px' });
      io.observe(s);
    } else {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pk-link'; b.textContent = 'Show more';
      b.onclick = function () { more(); if (at >= items.length) b.remove(); };
      host.appendChild(b);
    }
    return g;
  }

  /* ---------- The Photos panel ---------- */
  function panel(c, body, o) {
    o = o || {};
    var K = pk(), po = c.S.panelOpts || o;
    body.classList.add('ph-panel');
    var st = K.sticky(body);
    var chipList = [];
    var view = {
      c: c, host: null, field: null,
      q: function () { return po.q || ''; },
      chip: function () { return po.chip || ''; },
      chipName: function () { var x = chipList.filter(function (k) { return k.id === po.chip; })[0]; return x ? chipName(x) : ''; },
      onMore: function (kind) {
        if (kind === 'mine') seeAllMine(c, body, po.q || '');
        else seeAllFree(c, body, po.q || '', po.chip || '', view.chipName(), sync);
      }
    };
    /* One search for every photo view: the panel opens on the shared words, and takes them back when they changed in See
       all or the large gallery (no request: what those views asked is kept). */
    if (po.q == null && S() && S().shared) po.q = S().shared().q || '';
    function sync(q) {
      q = String(q == null ? '' : q);
      if (!body.isConnected || q === (po.q || '')) return;
      po.q = q;
      if (view.field) view.field.set(q);
      if (res) res.draw();
    }
    view.field = K.search(st, { placeholder: 'Search your photos and free photos', label: 'Search your photos and free photos', help: 'photos-search', value: po.q || '',
      onInput: function (q) { if (q === (po.q || '')) return; po.q = q; if (res) res.draw(); if (S() && S().set) S().set({ q: q }); } });
    view.field.el.classList.add('ph-search');
    view.field.input.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
      var first = body.querySelector('.ph-results .ph-cell');
      if (first && e.key === 'ArrowDown') { e.preventDefault(); first.focus(); }
    });
    var chipHost = div('ph-chips');
    st.appendChild(chipHost);
    dropZone(c, body);
    var main = div('ph-main');
    body.appendChild(main);
    view.host = main;
    var res = results(view);
    body.__phRes = res;
    /* Collection chips, each with a picture of its collection. */
    if (S()) S().collections().then(function (list) {
      if (!chipHost.isConnected || !list.length) return;
      chipList = list.slice().sort(function (a, b) {
        var ia = FIRST.indexOf(a.id), ib = FIRST.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      var row = K.chips(chipHost, chipList.map(function (x) { return { id: x.id, label: chipName(x), help: 'photos-chips' }; }), {
        value: po.chip || null, toggle: true, label: 'Photo collections',
        onChange: function (id) { po.chip = id || ''; res.draw(); }
      });
      row.el.classList.add('ph-chiprow');
      [].forEach.call(row.el.querySelectorAll('.pk-chip'), function (b, i) {
        var x = chipList[i], u = x && x.items && x.items[0] ? S().thumbOf(x.items[0]) : '';
        if (!u) return;
        var im = new Image();
        im.alt = ''; im.className = 'ph-chip-pv'; im.decoding = 'async'; im.loading = 'lazy'; im.draggable = false;
        im.src = u;
        im.onerror = function () { im.remove(); };
        b.insertBefore(im, b.firstChild);
      });
      if (po.chip && view.chipName()) res.draw();
    });
    /* Deep links to the free photos (?tool=stock, Photos › Free photos): straight into the gallery, Back to here. */
    if (o.tab === 'stock') seeAllFree(c, body, po.q || '', '', '', sync);
    listen(body, function (kind, d) {
      /* (not while the large gallery is open over it: it says again when it closes) */
      if (kind === 'search') { if (res && res.node.offsetParent !== null && !document.documentElement.classList.contains('lsg-locked')) sync(d.q); }
      else if (res) res.draw();
    });
  }
  /* While host is on the page: the shared search changed (kind "search") or the online libraries did (an answer, a key, a
     library switched on or off: kind "libs"). */
  /* A window listener that belongs to a piece of the panel. Each one already takes itself off the first time its event
     arrives after its node left the page; until then it held the whole old panel in memory (one more copy per time the
     panel was drawn, about 330 nodes and 150 listeners each). So every new registration first clears out the ones whose
     node has gone. */
  var WIN = [];
  /* A listener lives while its node is on the page. One whose node was on the page and is gone is let go at the next
     listener made (it would keep the whole closed panel alive); a node not yet on the page gets 5 s to arrive. */
  function winOn(type, h, node, nodeOf) {
    WIN = WIN.filter(function (w) {
      if (winSeen(w)) return true;
      if (!w.seen && Date.now() - w.at < 5000) return true;   /* (a node just made may not be on the page yet) */
      window.removeEventListener(w.type, w.h);
      return false;
    });
    window.addEventListener(type, h);
    var w = { type: type, h: h, node: node || null, nodeOf: nodeOf || null, at: Date.now(), seen: false };
    WIN.push(w);
    var tries = 0;
    (function look() { if (!winSeen(w) && ++tries < 300 && WIN.indexOf(w) >= 0) requestAnimationFrame(look); })();   /* (checked each frame until it is on the page) */
  }
  function winSeen(w) {
    var n = w.node || (w.nodeOf && w.nodeOf());
    if (n && n.isConnected) { w.seen = true; return true; }
    return false;
  }
  function listen(host, fn) {
    var on = {
      'le-photo-search': function (e) { fn('search', (e && e.detail) || {}); },
      'le-online-libs': function () { fn('libs'); }, 'le-stock-keys': function () { fn('libs'); }, 'le-stock-sources': function () { fn('libs'); }
    };
    Object.keys(on).forEach(function (k) {
      var h = function (e) { if (!host.isConnected) { window.removeEventListener(k, h); return; } on[k](e); };
      winOn(k, h, host);
    });
  }
  /* The design changed: a photo was added or removed, so "Your photos" may differ (redrawn only when it does). */
  function doc(c, body) {
    var res = body && body.__phRes;
    if (!res || !res.node.isConnected) return;
    res.mine();
  }

  /* ---------- Elements › Photos, its search and its row on the Elements home ---------- */
  function elOpen(c, host, opts) {
    opts = opts || {};
    /* The shared search: Elements › Photos opens on the words last searched in any photo view (and its own box shows them). */
    var Sx0 = S();
    if (!opts.q && Sx0 && Sx0.shared && Sx0.shared().q) {
      opts.q = Sx0.shared().q;
      if (c.S && c.S.panelOpts) c.S.panelOpts.cq = opts.q;
      var inp0 = c.E && c.E.panelBody && c.E.panelBody.querySelector('.el-head input[type="search"]');
      if (inp0 && !inp0.value) { inp0.value = opts.q; if (inp0.parentElement) inp0.parentElement.classList.add('has-value'); }
    } else if (opts.q && Sx0 && Sx0.set && Sx0.shared && Sx0.shared().q !== opts.q) Sx0.set({ q: opts.q });
    dropZone(c, host);
    var view = {
      c: c, host: host, field: null,
      q: function () { return opts.q || ''; }, chip: function () { return ''; }, chipName: function () { return ''; },
      onMore: function (kind) { c.openPanel('photos', { q: opts.q || '', tab: kind === 'free' ? 'free' : 'device' }); }
    };
    view.field = { set: function (w) {
      var inp = c.E && c.E.panelBody && c.E.panelBody.querySelector('.el-head input[type="search"]');
      if (inp) { inp.value = w; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    } };
    var r = results(view);
    listen(host, function (kind) { if (kind === 'libs') r.draw(); });
  }
  function elSearch(q, n) {
    if (!S() || !q) return Promise.resolve([]);
    return S().find(q, { limit: n || 12 }).then(function (r) {
      return r.items.map(function (it) {
        return { id: it.key, name: it.alt || 'Photo', thumb: S().thumbOf(it), insert: function (c) { return pick(c || window.LEStudio, it, 'stock'); } };
      });
    });
  }
  function elShelf(c, host) {
    if (!S()) return;
    var sec = document.createElement('section');
    sec.className = 'el-sec ph-shelf';
    sec.setAttribute('data-le-help', 'photos-shelf');
    sec.innerHTML = '<div class="el-sec-h"><h3>Photos</h3><button type="button" class="sx-link ph-shelf-all">See all</button></div><div class="el-sec-b"></div>';
    sec.querySelector('.ph-shelf-all').onclick = function () { c.openPanel('elements', { tab: 'photos' }); };
    var strip = div('ph-strip');
    strip.setAttribute('role', 'list');
    strip.setAttribute('aria-label', 'Photos');
    sec.querySelector('.el-sec-b').appendChild(strip);
    for (var i = 0; i < 6; i++) { var s = div('ph-item is-strip'); s.innerHTML = '<span class="pk-cell"><span class="pk-cell-art"><span class="skel"></span></span></span>'; strip.appendChild(s); }
    host.appendChild(sec);
    var sig = null, t = 0;
    paint();
    var onP = function () {
      if (!sec.isConnected) { window.removeEventListener('le-photos', onP); return; }
      clearTimeout(t);
      t = setTimeout(paint, 50);
    };
    winOn('le-photos', onP, sec);
    function paint() { Promise.all([minePhotos(c), S().find('', { limit: 10 })]).then(function (both) {
      if (!sec.isConnected) return;
      var mine = both[0].filter(function (a) { return a.inDesign || a.pending; }).slice(0, 3);
      var now = mine.map(function (a) { return a.id; }).join();
      if (now === sig) return;
      sig = now;
      var x = strip.scrollLeft;
      strip.textContent = '';
      mine.forEach(function (a) { var n = cell(c, a, 'mine', null, 'is-strip'); n.classList.add('is-strip'); strip.appendChild(n); });
      var free = both[1].items.slice(0, 10 - mine.length);
      free.forEach(function (it) { strip.appendChild(cell(c, it, 'stock', free, 'is-strip')); });
      strip.scrollLeft = x;
      if (!strip.children.length) { sec.remove(); return; }
      if (!strip._rove) { strip._rove = true; rove(strip); }
    }); }
  }

  /* ---------- Free vectors online (Elements › Illustrations, after the bundled ones; Elements search) ----------
     Openverse: SVG files under CC0 or the public domain mark only; Pixabay (with a saved key): its vector search under the
     Pixabay Content License; Iconify: open-source icon sets under permissive licences only. Searched only for a typed
     search and only once online libraries are allowed. An SVG file (Iconify, Openverse) comes in as an editable SVG layer,
     the rest as pictures; each keeps its credit. Nothing from these libraries is ever bundled with the app. */
  function vectors(c, host, q) {
    host.textContent = '';
    q = String(q || '').trim();
    if (!q || !S()) return Promise.resolve();
    var wrap = div('ph-vectors');
    wrap.setAttribute('data-group', 'vectors');
    host.appendChild(wrap);
    if (S().consent() === '') {
      if (!S().askable('vector')) return Promise.resolve();
      var body0 = pk().section(wrap, { title: 'Free vectors online', help: 'photos-vectors' });
      S().setupLine(body0, c, 'vector');
      listen(wrap, function (kind) { if (kind === 'libs' && S().consent() === 'allow' && wrap.isConnected) vectors(c, host, q); });
      return Promise.resolve();
    }
    if (S().consent() !== 'allow' || !S().askable('vector')) { wrap.remove(); return Promise.resolve(); }
    var wait = skeletons(wrap, 6);
    return S().findOnline(q, { kind: 'vector', perPage: 12 }).then(function (res) {
      if (!wrap.isConnected) return;
      wait.remove();
      if (!res.items.length) { wrap.remove(); return; }
      var names = res.providers.map(function (id) { return id === 'openverse' ? 'Openverse (CC0 and public domain)' : id === 'iconify' ? 'Iconify (open-source icons)' : id.charAt(0).toUpperCase() + id.slice(1); });
      var body = pk().section(wrap, { title: 'Free vectors online', count: res.items.length, help: 'photos-vectors', desc: 'From ' + names.join(', ').replace(/, ([^,]*)$/, ' and $1') + '. SVG files come in as editable vectors, the rest as pictures; each keeps its credit.' });
      grid(c, body, res.items, 'stock', res.items);
    });
  }
  function elVectors(q, n) {
    if (!S() || !q || S().consent() !== 'allow') return Promise.resolve([]);
    return S().findOnline(q, { kind: 'vector', perPage: n || 12 }).then(function (r) {
      return r.items.map(function (it) { return { id: it.key, name: it.alt || 'Vector', thumb: S().thumbOf(it), insert: function (c) { return pick(c || window.LEStudio, it, 'stock'); } }; });
    });
  }

  window.LEStudioPhotos = { panel: panel, doc: doc, elOpen: elOpen, vectors: vectors, elVectors: elVectors, elSearch: elSearch, elShelf: elShelf, _slotTarget: slotTarget };
  P._photos = panel;
  P._photosDoc = doc;
})();
