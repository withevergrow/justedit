/* JustEdit Design Studio: Copy to more sizes (docs/PANEL-UX.md "Copy to more sizes").
   Pick several sizes and get one editable page per size, each adapted by the same layout engine as Design → Resize
   (c.size.compute from c.size.source, exactly as Export → Every size adapts its files). The new pages go after the current
   page in one undo step (the pages module's undo: one Ctrl+Z removes them all).
   Entry points: a card on Design → Resize, "Add these as pages to edit" on Export → Every size, the title menu and the app
   menu (command resizeCopy). The chosen sizes are shared with Export → Every size (localStorage le-studio-export-sizes).
   Loaded by le-studio-lazy.js (M.defer id 'resizecopy'). */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var SIZE_KEY = 'le-studio-export-sizes';   /* shared with le-studio-export.js */
  var DEFAULT_SIZES = ['ig-post', 'ig-portrait', 'ig-story', 'fb-post', 'x-post', 'li-post'];
  var MAX_PAGES = 40;
  var PV = 160;                              /* preview pixels on the long edge */
  var CARD = null;                           /* the card on Design → Resize while it is shown */
  var WANT = 0;                              /* a menu asked for the card: bring it into view and focus its title */

  /* ---------- Sizes chosen (shared with Export → Every size) ---------- */
  function saved(c) { var s = c.lsGet(SIZE_KEY, null); return s && typeof s === 'object' ? s : {}; }
  function normSize(z) {
    var w = Math.round(z.w), h = Math.round(z.h);
    return { id: z.id || ('custom-' + w + 'x' + h), name: z.name || ('Custom ' + w + ' × ' + h), w: w, h: h, group: z.group || 'Your sizes' };
  }
  function customs(c) {
    var s = saved(c);
    return (Array.isArray(s.custom) ? s.custom : []).filter(function (z) { return z && z.w >= 16 && z.h >= 16; }).slice(0, 12).map(normSize);
  }
  function ids(c) { var s = saved(c); return Array.isArray(s.ids) ? s.ids.slice() : DEFAULT_SIZES.slice(); }
  function setIds(c, list, custom) {
    var s = saved(c);
    s.ids = list;
    if (custom) s.custom = custom;
    if (!Array.isArray(s.custom)) s.custom = [];
    c.lsSet(SIZE_KEY, s);
  }
  function allSizes(c) { return c.SIZES.map(normSize).concat(customs(c)); }
  function chosen(c) {
    var on = ids(c);
    return allSizes(c).filter(function (z) { return on.indexOf(z.id) >= 0; });
  }

  /* ---------- The core: adapted, editable pages ---------- */
  /* The page the sizes are made from: the open page, or (while a size is previewed on the canvas) the page before it. */
  function current(c) { var pv = c.S.preview; return pv && pv.type === 'size' && pv.pre ? pv.pre : c.doc(); }
  function same(z, d) { return z.w === d.width && z.h === d.height; }
  function pageName(z) { return /^Custom\s/.test(z.name) ? z.name : z.name + ' · ' + z.w + ' × ' + z.h; }
  function remap(c, d, keep) {
    var map = {};
    (d.layers || []).forEach(function (l) { map[l.id] = l.id === keep ? l.id : c.newId('l'); });
    (d.layers || []).forEach(function (l) { l.id = map[l.id]; if (l.groupId) l.groupId = map[l.groupId] || null; });
    return d;
  }
  /* One adapted page for size z, from the same source and settings the Resize panel uses. Never touches the open page. */
  function adapted(c, cur, z, over) {
    var src = c.size.source(cur, c.size.chain());
    var d = c.size.compute(src.from, z.w, z.h, c.size.opts(Object.assign({ region: src.region }, over || {})));
    delete d.carousel;
    delete d.id;
    delete d.hidden;
    var pr = d.print;
    if (pr && !(pr.w > 0 && pr.h > 0 && Math.abs((z.w / z.h) / (pr.w / pr.h) - 1) < 0.01)) delete d.print;   /* print meta only while the paper shape still fits */
    return d;
  }
  /* What a run would do: { make: [size], skip: [size], room } */
  function plan(c, sizes) {
    var cur = current(c);
    var list = (sizes || []).map(normSize).filter(function (z) { return z.w >= 16 && z.h >= 16; });
    var make = list.filter(function (z) { return !same(z, cur); });
    var skip = list.filter(function (z) { return same(z, cur); });
    var n = c.S.project ? c.S.project.pages.length : 0;
    return { make: make, skip: skip, room: Math.max(0, MAX_PAGES - n), pages: n };
  }
  function tooMany(pl) {
    return pl.room <= 0
      ? 'A design can have up to ' + MAX_PAGES + ' pages, and this one is full. Delete some pages first.'
      : 'A design can have up to ' + MAX_PAGES + ' pages. ' + (pl.room === 1 ? 'Only 1 more fits' : 'Only ' + pl.room + ' more fit') + ', so choose fewer sizes.';
  }
  /* Adds one editable page per size after the current page, as one undo step, and opens the first of them.
     sizes: [{ id, name, w, h }]; over: { sizeId: { fit, focal } } (Export → Every size's per-size choices).
     Resolves { added, skipped, pages: [index] } or null when nothing was added (and says why). */
  function addSizesAsPages(c, sizes, over, opts) {
    opts = opts || {};
    if (!c.S.project) { c.toast('Open a design first.'); return null; }
    if (c.scene && c.scene._commitEdit) c.scene._commitEdit(true);   /* a text being typed is part of the page */
    if (c.S.preview) {
      if (c.S.preview.type === 'size') c.size.cancel();
      else { c.toast('Finish the preview first, then try again.'); return null; }
    }
    var pl = plan(c, sizes);
    if (!pl.make.length) { c.toast(pl.skip.length ? 'This page is already that size. Choose other sizes.' : 'Choose at least one size.'); return null; }
    if (pl.make.length > pl.room) { c.toast(tooMany(pl)); return null; }
    c.syncProject();
    var p = c.S.project, at = p.activePage, cur = c.doc();
    var base = c.baseLayer();
    var made = pl.make.map(function (z) {
      var d = adapted(c, cur, z, (over || {})[z.id]);
      remap(c, d, base ? base.id : null);   /* fresh ids; the photo keeps its id, so it stays the photo Resize reframes on every page */
      d.name = pageName(z);
      return d;
    });
    c.S.pageThumbs = {};
    var label = 'Copy to ' + made.length + (made.length > 1 ? ' sizes' : ' size');
    var res = c.pages && c.pages.insert ? c.pages.insert(made, at, label) : fallbackInsert(c, made, at);
    if (!res) return null;
    c.markDirty();
    if (opts.close !== false) c.closePanel();
    var msg = 'Added ' + made.length + (made.length > 1 ? ' pages' : ' page') + (pl.skip.length ? '. Skipped ' + pl.skip.length + ' already this size.' : ' to edit.');
    c.toast(msg, { action: { label: 'Undo', fn: function () { if (res.undo && !res.undo()) c.toast('Use Undo in the header to step back.'); } } });
    return { added: made.length, skipped: pl.skip.length, pages: made.map(function (d, i) { return at + 1 + i; }) };
  }
  /* Without the pages module (it failed to download): insert, open the first, and offer the toast's Undo. */
  function fallbackInsert(c, made, at) {
    var p = c.S.project;
    Array.prototype.splice.apply(p.pages, [at + 1, 0].concat(made));
    var n = p.pages.length;
    c.loadPage(at + 1);
    return { undo: function () {
      if (c.S.project !== p || p.pages.length !== n) return false;
      c.syncProject();
      p.pages.splice(at + 1, made.length);
      c.S.pageThumbs = {};
      c.loadPage(Math.min(at, p.pages.length - 1));
      c.markDirty();
      return true;
    } };
  }

  /* ---------- Previews (hidden renders at 160 px) ----------
     Kept per size while the page and the Resize settings stay the same (PVC.sig), so toggling sizes or drawing the panel
     again does not render them again; dropped (and released) as soon as either changes. */
  var PVC = { sig: '', by: {} };
  function cacheFor(s) {
    if (PVC.sig === s) return PVC.by;
    Object.keys(PVC.by).forEach(function (k) { var cv = PVC.by[k]; if (cv && !cv.isConnected) cv.width = cv.height = 0; });
    PVC = { sig: s, by: {} };
    return PVC.by;
  }
  function sizeBox(z, bw, bh) { var k = Math.min(bw / z.w, bh / z.h); return { w: Math.max(6, Math.round(z.w * k)), h: Math.max(6, Math.round(z.h * k)) }; }
  function show(art, cv) {
    var old = art.querySelector('canvas');
    if (old && old !== cv) old.remove();
    cv.setAttribute('aria-hidden', 'true');
    art.appendChild(cv);
    art.classList.add('is-ready');
  }
  function previewInto(c, cur, z, art, cache) {
    var key = z.id + '|' + z.w + 'x' + z.h;
    if (cache[key]) { show(art, cache[key]); return Promise.resolve(); }
    var d = adapted(c, cur, z, null);
    var scale = Math.min(1, PV / Math.max(z.w, z.h));
    return c.hiddenRender(d, scale, { small: true }).then(function (cv) {
      if (PVC.by === cache) cache[key] = cv;
      if (art.isConnected) show(art, cv);
      else if (PVC.by !== cache) cv.width = cv.height = 0;
    });
  }
  /* Paints previews one after another; a newer call (or a card that left the page) stops the older one. */
  function paintPreviews(c, items, token, s) {
    var cur = current(c), cache = cacheFor(s);
    var chain = Promise.resolve();
    items.forEach(function (it) {
      chain = chain.then(function () {
        if (token() || !it.art.isConnected) return null;
        return previewInto(c, cur, it.z, it.art, cache).catch(function () { it.art.classList.add('is-ready'); });
      });
    });
    return chain;
  }
  function sig(c) {
    try { var d = current(c); return [d.width, d.height, LE.project.fingerprint(JSON.stringify(d)), JSON.stringify(c.size.opts()), c.size.chain()].join('|'); } catch (e) { return String(Date.now()); }
  }

  /* ---------- The card on Design → Resize ----------
     Two ways to use the sizes, always both on offer (a switch at the top of the card):
     - Copy to new pages: every chosen size is a tick box (Select all / None); "Add N pages" adds only
       the ticked ones. The built-in list starts unticked (one size is one click); sizes chosen in Choose sizes start ticked.
     - Resize this page: one size at a time (the first ticked one to start with); the button replaces the open page in
       place, one undo step, the same as picking a size in the Resize list below. */
  var MODE = 'copy', ON = {}, ONE = null;
  /* Ticked: what was ticked or unticked by hand on this visit, else ticked only when the person chose these sizes themselves
     (Choose sizes). The built-in starting list is never pre-ticked, so picking one size is one click. */
  function isOn(c, id) { return Object.prototype.hasOwnProperty.call(ON, id) ? !!ON[id] : Array.isArray(saved(c).ids); }
  function addLabel(c, n) {
    var p = c.S.project;
    var multi = p && p.pages.length > 1;
    var t = n ? 'Add ' + n + (n > 1 ? ' pages' : ' page') : 'Add pages';
    return multi && n ? t + ' from page ' + (p.activePage + 1) : t;
  }
  /* The sizes ticked for copying: chosen sizes that are not this page's size and not unticked. */
  function picked(c) {
    var cur = current(c);
    return chosen(c).filter(function (z) { return !same(z, cur) && isOn(c, z.id); });
  }
  function oneSize(c) {
    var cur = current(c), list = chosen(c).filter(function (z) { return !same(z, cur); });
    var z = list.filter(function (x) { return x.id === ONE; })[0] || list.filter(function (x) { return isOn(c, x.id); })[0] || list[0] || null;
    ONE = z ? z.id : null;
    return z;
  }
  /* Resize this page in place to size z (Design → Resize's own engine: one undo step, kept in Size history). */
  function replaceWith(c, z) {
    if (!c.S.project) { c.toast('Open a design first.'); return null; }
    if (!z) { c.toast('Choose a size first.'); return null; }
    if (c.scene && c.scene._commitEdit) c.scene._commitEdit(true);
    if (c.S.preview && c.S.preview.type !== 'size') { c.toast('Finish the preview first, then try again.'); return null; }
    if (c.S.preview) c.size.cancel();
    if (same(z, c.doc())) { c.toast('This page is already that size.'); return null; }
    c.size.apply(z.w, z.h, z.name);
    return { w: z.w, h: z.h };
  }
  function card(c, o) {
    var sec = c.ui.section('Copy to more sizes', '<button type="button" class="sx-link rc-choose" aria-haspopup="dialog">Choose sizes</button>');
    sec.classList.add('rc-card');
    sec.setAttribute('data-le-help', 'resize.copy');
    var h3 = sec.querySelector('.sx-sec-head h3');
    h3.id = 'rc-title';
    h3.tabIndex = -1;
    var b = sec.querySelector('.sx-sec-body');
    b.innerHTML = '<div class="rc-mode" role="radiogroup" aria-label="What to do with the sizes">' +
        '<button type="button" role="radio" data-mode="copy">' + c.ic('copy') + '<span>Copy to new pages</span></button>' +
        '<button type="button" role="radio" data-mode="replace">' + c.ic('resize') + '<span>Resize this page</span></button></div>' +
      '<p class="rc-lede"></p>' +
      '<div class="rc-pick"><button type="button" class="sx-link rc-all">Select all</button><button type="button" class="sx-link rc-nothing">None</button><span class="rc-count" aria-hidden="true"></span></div>' +
      '<ul class="rc-strip rc-grid" role="list" aria-label="Sizes to add" data-pk-noswipe></ul>' +
      '<p class="rc-status" aria-live="polite"></p>' +
      '<div class="rc-act"><button type="button" class="btn rc-go"><span>Add pages</span></button></div>';
    var strip = b.querySelector('.rc-strip'), status = b.querySelector('.rc-status'), go = b.querySelector('.rc-go'), lede = b.querySelector('.rc-lede');
    var pick = b.querySelector('.rc-pick'), count = b.querySelector('.rc-count');
    var tok = 0, lastSig = '';
    function usableNow() { var cur = current(c); return chosen(c).filter(function (z) { return !same(z, cur); }); }
    function paint() {
      var my = ++tok;
      var list = chosen(c), cur = current(c), copy = MODE === 'copy';
      var usable = usableNow(), one = copy ? null : oneSize(c);
      [].forEach.call(b.querySelectorAll('.rc-mode [data-mode]'), function (x) {
        var here = x.getAttribute('data-mode') === MODE;
        x.setAttribute('aria-checked', String(here));
        x.tabIndex = here ? 0 : -1;
      });
      lede.textContent = copy ? 'Keeps this page and adds an editable copy at each size you tick.' : 'Changes this page to the size you pick. Undo takes it back.';
      strip.setAttribute('aria-label', copy ? 'Sizes to add' : 'Size for this page');
      strip.innerHTML = '';
      var items = [];
      if (!list.length) {
        var none = c.h('<li class="rc-none"><button type="button" class="rc-add">' + c.ic('plus') + '<span>Choose sizes</span></button></li>');
        none.querySelector('button').onclick = function () { sheet(c); };
        strip.appendChild(none);
      }
      usable.concat(list.filter(function (z) { return same(z, cur); })).forEach(function (z) {
        var skip = same(z, cur);
        var on = !skip && (copy ? isOn(c, z.id) : !!one && one.id === z.id);
        var bx = sizeBox(z, 76, 60);
        var li = c.h('<li class="rc-cell"><button type="button" class="rc-item' + (skip ? ' is-same' : '') + '" aria-pressed="' + on + '"' + (skip ? ' disabled' : '') +
          ' data-size="' + c.esc(z.id) + '" aria-label="' + c.esc(z.name + ', ' + z.w + ' by ' + z.h + (skip ? ', same as this page, skipped' : '')) + '">' +
          '<span class="rc-art"><span class="rc-pv" style="width:' + bx.w + 'px;height:' + bx.h + 'px"></span><i class="rc-tick" aria-hidden="true">' + c.ic('check') + '</i></span>' +
          '<b>' + c.esc(z.name) + '</b><small>' + (skip ? 'This size' : z.w + ' × ' + z.h) + '</small></button></li>');
        var btn = li.querySelector('button');
        if (!skip) btn.onclick = function () {
          if (MODE === 'copy') ON[z.id] = !isOn(c, z.id);
          else ONE = z.id;
          paintSel();
        };
        strip.appendChild(li);
        if (!skip) items.push({ z: z, art: li.querySelector('.rc-pv') });
      });
      pick.hidden = !copy || usable.length < 2;
      paintSel();
      lastSig = sig(c);
      paintPreviews(c, items, function () { return my !== tok; }, lastSig);
    }
    /* The ticks, the count, the button and the status line (no new previews). */
    function paintSel() {
      var copy = MODE === 'copy', usable = usableNow();
      var sel = copy ? picked(c) : [], one = copy ? null : oneSize(c), pl = plan(c, sel), n = pl.make.length;
      [].forEach.call(strip.querySelectorAll('.rc-item:not(.is-same)'), function (x) {
        var id = x.getAttribute('data-size');
        x.setAttribute('aria-pressed', String(copy ? isOn(c, id) : !!one && one.id === id));
      });
      count.textContent = copy && usable.length ? sel.length + ' of ' + usable.length + ' ticked' : '';
      go.innerHTML = c.ic(copy ? 'copy' : 'resize') + '<span></span>';
      var label = go.querySelector('span');
      if (copy) {
        label.textContent = addLabel(c, n);
        go.disabled = !n || n > pl.room;
        status.textContent = !chosen(c).length ? 'No sizes chosen yet.'
          : !usable.length ? 'Every chosen size is this page’s size. Choose other sizes.'
          : !n ? 'Tick at least one size.'
          : n > pl.room ? tooMany(pl)
          : c.S.project && c.S.project.pages.length > 1 ? 'Copies page ' + (c.S.project.activePage + 1) + ' only. The other pages stay as they are.' : '';
      } else {
        label.textContent = one ? 'Resize this page to ' + one.w + ' × ' + one.h : 'Resize this page';
        go.disabled = !one;
        status.textContent = one ? '' : 'Choose a size other than this page’s.';
      }
      status.hidden = !status.textContent;
    }
    [].forEach.call(b.querySelectorAll('.rc-mode [data-mode]'), function (x) {
      x.onclick = function () { var m = x.getAttribute('data-mode'); if (MODE !== m) { MODE = m; paint(); } };
      x.onkeydown = function (e) {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) < 0) return;
        e.preventDefault();
        MODE = MODE === 'copy' ? 'replace' : 'copy';
        paint();
        var t = b.querySelector('.rc-mode [data-mode="' + MODE + '"]');
        if (t) t.focus();
      };
    });
    b.querySelector('.rc-all').onclick = function () { chosen(c).forEach(function (z) { ON[z.id] = true; }); paintSel(); };
    b.querySelector('.rc-nothing').onclick = function () { chosen(c).forEach(function (z) { ON[z.id] = false; }); paintSel(); };
    sec.querySelector('.rc-choose').onclick = function () { sheet(c); };
    go.onclick = function () {
      if (MODE === 'copy') addSizesAsPages(c, picked(c), null);
      else replaceWith(c, oneSize(c));
    };
    paint();
    CARD = { el: sec, paint: paint, fresh: function () { return lastSig === sig(c); } };
    if (o && o.copy) { delete o.copy; WANT = Date.now(); }
    if (WANT) {
      clearTimeout(card.t);
      card.t = setTimeout(function () {
        var el = CARD && CARD.el;
        if (!el || !el.isConnected || Date.now() - WANT > 4000) { WANT = 0; return; }
        WANT = 0;
        var t = el.querySelector('#rc-title');
        try { el.scrollIntoView({ block: 'start', behavior: c.reduced && c.reduced() ? 'auto' : 'smooth' }); } catch (e) {}
        try { t.focus({ preventScroll: true }); } catch (e) {}
        el.classList.add('is-attn');
        setTimeout(function () { el.classList.remove('is-attn'); }, 1400);
      }, 80);
    }
    return sec;
  }
  /* Design → Resize: the card goes right under "Current page" (le-studio-panels-more.js draws the tab; it is not changed). */
  function wrapDesign() {
    var spec = P.design;
    if (!spec || spec._rc) return;
    var orig = spec.render;
    spec._rc = true;
    spec.render = function (c, body, o) {
      var r = orig.apply(this, arguments);
      CARD = null;
      if (((o && o.tab) || 'gallery') !== 'sizes' || !c.S.project) return r;
      var head = body.querySelector('.sx-cur-size');
      if (!head) return r;   /* the Resize view is still downloading: the panel draws again when it arrives */
      var el = card(c, o);
      head.parentNode.insertBefore(el, head.nextSibling);
      return r;
    };
  }

  /* ---------- Choose sizes (a dialog; a bottom sheet on a phone) ---------- */
  function sheet(c) {
    if (!c.S.project) { c.toast('Open a design first.'); return; }
    var on = ids(c);
    var cur = current(c);
    var box = c.h('<div class="rc-sheet"><p class="rc-lede">Each size you pick becomes a new page you can edit. Your choice is kept for next time.</p></div>');
    var groups = {}, order = [];
    allSizes(c).forEach(function (z) { if (!groups[z.group]) { groups[z.group] = []; order.push(z.group); } groups[z.group].push(z); });
    var chipsAll = [];
    function makeChip(z) {
      var bx = sizeBox(z, 22, 22);
      var here = same(z, cur);
      var b = c.h('<button type="button" class="rc-chip" aria-pressed="' + (on.indexOf(z.id) >= 0) + '" data-size="' + c.esc(z.id) + '">' +
        '<i class="rc-ratio" aria-hidden="true"><i style="width:' + bx.w + 'px;height:' + bx.h + 'px"></i></i>' +
        '<span><b>' + c.esc(z.name) + '</b><small>' + z.w + ' × ' + z.h + (here ? ' · this page' : '') + '</small></span>' +
        '<i class="rc-tick" aria-hidden="true">' + c.ic('check') + '</i></button>');
      b.onclick = function () {
        var i = on.indexOf(z.id);
        if (i >= 0) on.splice(i, 1); else { on.push(z.id); ON[z.id] = true; }
        b.setAttribute('aria-pressed', String(i < 0));
        setIds(c, on);
        count();
      };
      chipsAll.push(b);
      return b;
    }
    function group(g) {
      return c.h('<section class="rc-group" data-group="' + c.esc(g) + '"><h4 class="sx-sub">' + c.esc(g) + '</h4><div class="rc-chips" role="group" aria-label="' + c.esc(g) + ' sizes"></div></section>');
    }
    order.forEach(function (g) {
      var sec = group(g);
      var host = sec.querySelector('.rc-chips');
      groups[g].forEach(function (z) { host.appendChild(makeChip(z)); });
      box.appendChild(sec);
    });
    var form = c.h('<form class="rc-custom" aria-label="Add your own size"><h4 class="sx-sub">Your own size</h4><div class="rc-custom-row">' +
      '<label>Width<input class="sx-input" type="number" inputmode="numeric" min="16" max="8000" value="' + cur.width + '"></label><span aria-hidden="true">×</span>' +
      '<label>Height<input class="sx-input" type="number" inputmode="numeric" min="16" max="8000" value="' + cur.height + '"></label>' +
      '<button type="submit" class="btn btn-sm">Add size</button></div></form>');
    form.onsubmit = function (e) {
      e.preventDefault();
      var ins = form.querySelectorAll('input');
      var w = c.clamp(Math.round(Number(ins[0].value) || 0), 16, 8000), hh = c.clamp(Math.round(Number(ins[1].value) || 0), 16, 8000);
      var z = normSize({ w: w, h: hh });
      var cs = customs(c);
      if (!cs.some(function (x) { return x.id === z.id; })) cs.push(z);
      if (on.indexOf(z.id) < 0) on.push(z.id);
      ON[z.id] = true;
      setIds(c, on, cs.slice(-12).map(function (x) { return { id: x.id, name: x.name, w: x.w, h: x.h }; }));
      var chip = chipsAll.filter(function (x) { return x.getAttribute('data-size') === z.id; })[0];
      if (chip) chip.setAttribute('aria-pressed', 'true');
      else {
        var mine = box.querySelector('.rc-group[data-group="Your sizes"]');
        if (!mine) { mine = group('Your sizes'); box.insertBefore(mine, form); }
        chip = makeChip(z);
        mine.querySelector('.rc-chips').appendChild(chip);
      }
      count();
      try { chip.focus(); chip.scrollIntoView({ block: 'nearest' }); } catch (err) {}
    };
    box.appendChild(form);
    var foot = null, addBtn = null, note = null;
    function count() {
      var pl = plan(c, chosen(c));
      var n = pl.make.length;
      if (addBtn) { addBtn.textContent = addLabel(c, n); addBtn.disabled = !n || n > pl.room; }
      if (note) note.textContent = n > pl.room ? tooMany(pl) : (pl.skip.length ? pl.skip.length + ' already this size, skipped.' : n ? n + (n > 1 ? ' sizes' : ' size') + ' chosen.' : 'Pick at least one size.');
      if (CARD && CARD.el.isConnected) CARD.paint();
    }
    c.openModal('Choose <em>sizes</em>', box, { wide: true });
    var mcard = box.closest('.sx-modal-card');
    if (mcard) mcard.classList.add('rc-modal');
    foot = c.modalFoot();
    if (foot) {
      note = c.h('<p class="sx-note rc-foot-note" aria-live="polite"></p>');
      var done = c.h('<button type="button" class="btn">Done</button>');
      done.onclick = function () { c.closeModal(); };
      addBtn = c.h('<button type="button" class="btn btn-primary rc-sheet-go"></button>');
      addBtn.onclick = function () { c.closeModal(); addSizesAsPages(c, chosen(c), null); };
      foot.appendChild(note); foot.appendChild(done); foot.appendChild(addBtn);
    }
    count();
  }

  /* ---------- Command, hooks ---------- */
  /* resizeCopy: from a menu, Design → Resize with the card in view; with { sizes, over } (Export → Every size), add at once. */
  CMDS.resizeCopy = function (c, arg) {
    c = c || window.LEStudio;
    if (c.closePop) c.closePop();
    if (arg && typeof arg === 'object' && Array.isArray(arg.sizes)) return addSizesAsPages(c, arg.sizes, arg.over || null, arg);
    if (!c.S.project) { c.toast('Open a design first.'); return null; }
    if (arg === 'choose') { sheet(c); return null; }
    c.openPanel('design', { tab: 'sizes', copy: true });
    return null;
  };
  hook('init', function () { wrapDesign(); });
  /* The previews follow edits (after a pause) while the card is shown. */
  var liveT = 0;
  hook('change', function (c) {
    if (!CARD || !CARD.el.isConnected) return;
    clearTimeout(liveT);
    liveT = setTimeout(function () { if (CARD && CARD.el.isConnected && !CARD.fresh()) CARD.paint(); }, 900);
  });
  wrapDesign();

  window.LEStudioResizeCopy = {
    add: function (c, sizes, over, opts) { return addSizesAsPages(c || window.LEStudio, sizes, over, opts); },
    plan: function (c, sizes) { c = c || window.LEStudio; var pl = plan(c, sizes || chosen(c)); return { make: pl.make.map(function (z) { return z.id; }), skip: pl.skip.map(function (z) { return z.id; }), room: pl.room }; },
    chosen: function (c) { return chosen(c || window.LEStudio); },
    picked: function (c) { return picked(c || window.LEStudio).map(function (z) { return z.id; }); },
    replace: function (c, z) { return replaceWith(c || window.LEStudio, z ? normSize(z) : null); },
    mode: function (m) { if (m === 'copy' || m === 'replace') { MODE = m; if (CARD && CARD.el.isConnected) CARD.paint(); } return MODE; },
    choose: function (c) { sheet(c || window.LEStudio); },
    MAX_PAGES: MAX_PAGES
  };
})();
