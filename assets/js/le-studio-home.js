/* JustEdit: the studio home (docs/research/UI-REDESIGN-SPEC-2026-11.md §9.1, WP5).
   It replaces the old start screen and the "What are you making?" dialog. It is drawn into #sx-start by
   LEStudioPanels._start(ctx, host), which le-studio.js calls from showStart(). Nothing else of the studio changes.

   What is on it, top to bottom
     - "What are you making?" and one search-or-create field. It lists sizes, jobs, quick makers, templates and tools in
       one list (arrows and Enter, Esc clears, "/" focuses it) and never lists anything that cannot be opened here.
       Typing "1200 x 628" offers a design of that size.
     - Six starts, one filled: Open a photo, Social post (opens the size sheet), Remove a background, Invoice or quote,
       Sign a PDF, Custom size. The eight "What are you making?" jobs are found by search.
     - Your designs: real thumbnails (the saved one, or a drawn placeholder in the page's colour), name, last edited.
       Photo designs, maker pages and business documents sit in one row. Hidden when there are none.
     - Templates for this week: chips (For you, Instagram, Stories, the season, Business, Invitations, Print) and a row of
       pictures. "For you" is the last size or category used on this device (localStorage "le-home").
     - Quick makers: the makers row (filled by le-studio-makers.js; the row's skeleton below is the contract).
   Choosing a size (the size sheet, Custom size, a size from search) opens the editor on that size with Templates already
   filtered to it, and remembers it.

   The sidebar switches the main area between Home, Templates (all of them), Quick makers and Your designs.
   Contract for other files
     LE.home.render(ctx, host)       draw the home into host (this is what P._start calls)
     LE.home.startSize(ctx, size)    size = { w, h, name }: new design + Templates filtered to it
     LE.home.search(q)               the search results for q (array of { type, title, sub, run }) for tests and agents
   Hooks it relies on: ctx.newDesign, ctx.openPanel, ctx.pickFiles, ctx.openProject, ctx.openModal/closeModal/openPop,
   LE.project, LE.templates (module "templates"), LEStudioMakers.cards (module "makers"), LE.start (module "start"). */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels;
  if (!P) return;
  var d = document;
  var KEY = 'le-home';
  var M = LE.modules;

  /* ---------- Small helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function h(html) { var t = d.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function root() { var r = d.documentElement.getAttribute('data-root') || '../'; return r.replace(/\/?$/, '/'); }
  function mem() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function remember(o) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(mem(), o, { at: Date.now() }))); } catch (e) {} }
  function need(id) { return M && M.has && M.has(id) ? M.need(id) : Promise.reject(new Error('no module ' + id)); }
  function idle(fn) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 300); }
  function svg(p, cls) { return '<svg class="' + (cls || 'sh-ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }
  var IC = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    tpl: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5v11"/>',
    wand: '<path d="m4 20 11-11"/><path d="m14 4 .8 1.7L16.5 6.5l-1.7.8L14 9l-.8-1.7L11.5 6.5l1.7-.8z"/><path d="m19 11 .5 1 1 .5-1 .5-.5 1-.5-1-1-.5 1-.5z"/>',
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    cut: '<circle cx="12" cy="9" r="3.2"/><path d="M5.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M3 3h3M3 3v3M21 3h-3M21 3v3M3 21h3M3 21v-3M21 21h-3M21 21v-3"/>',
    sign: '<path d="M3 17c2.5-2 4-8 6.5-8 2.8 0-.8 8 2.2 8 2 0 2.6-3.5 4.6-3.5 1.6 0 1.7 2.5 4.7 2.5"/><path d="M3 21h18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    size: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 8h6"/>',
    job: '<path d="M4 20 9 7l8 8z"/><path d="M14 4v2M19 9h2M16.5 6.5 18 5"/>',
    tool: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2-.5-.5-2z"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>'
  };
  function ic(n, cls) { return svg(IC[n] || IC.arrow, cls); }
  function when(ts) {
    if (!ts) return '';
    var diff = (Date.now() - ts) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.round(diff / 60) + ' min ago';
    if (diff < 86400) return Math.round(diff / 3600) + ' h ago';
    var days = Math.round(diff / 86400);
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + ' days ago';
    return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  function sizeArt(w, hh, bw, bh) {
    var s = Math.min(bw / w, bh / hh);
    return '<span class="sx-size-art"><i style="width:' + Math.max(4, Math.round(w * s)) + 'px;height:' + Math.max(4, Math.round(hh * s)) + 'px"></i></span>';
  }
  function pdfUrl(q) { return root() + 'pdf-studio/' + (q ? '?' + q : ''); }

  /* ---------- State of the one live home ---------- */
  var ST = { c: null, host: null, view: 'home', urls: [], idx: null, tplIx: null, chip: 'foryou' };
  function trackUrl(blob) { var u = URL.createObjectURL(blob); ST.urls.push(u); return u; }
  function release() { ST.urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); ST.urls = []; ST.thumbUrl = {}; }
  /* One object URL per design thumbnail while the home is drawn (search rows reuse it on every keystroke). */
  function thumbUrl(p) { ST.thumbUrl = ST.thumbUrl || {}; return ST.thumbUrl[p.id] || (ST.thumbUrl[p.id] = trackUrl(p.thumb)); }
  /* A thumbnail made only when its card nears the screen (P._lazyThumb), its URL released with the home. */
  function lazyThumb(art, blob, done, eager) {
    if (P._lazyThumb) { P._lazyThumb(art, blob, { track: function (u) { ST.urls.push(u); }, done: done, eager: eager }); return; }
    var img = new Image();
    img.alt = ''; img.decoding = 'async';
    img.onload = function () { art.classList.add('has-img'); if (done) done(img); };
    img.src = trackUrl(blob);
    art.appendChild(img);
  }
  /* Opening a design: the card answers at once, a progress bar shows if it takes more than 150 ms (P._opening). A design
     deleted meanwhile (in another tab) leaves the list. */
  function openCard(c, p, card) {
    var go = function () { return c.openProject(p.id); };
    return P._opening ? P._opening(card, go, { name: p.name, fail: function (err) { if (err && err.gone) dropById(p.id); } }) : go();
  }
  /* Designs a design list draws before its cards arrive: the count the last list found (null on a first visit). */
  function knownDesigns() {
    var n = LE.project && LE.project.knownCount ? LE.project.knownCount() : null;
    return n == null ? null : n + businessDocs().length;
  }
  /* Placeholder cards with the same boxes as the real ones (the same classes, text lines held by a space). */
  function skelCards(n) {
    var one = '<div class="sh-card sh-skel" aria-hidden="true"><span class="sh-card-art"></span><b>&nbsp;</b><small>&nbsp;</small><i class="sh-skel-more"></i></div>';
    return new Array(n + 1).join(one);
  }
  function readError(err) {
    return /another tab/.test(err && err.message) ? err.message : 'They are still on this device. Try again in a moment.';
  }
  function errorBox(err) {
    var box = h('<div class="sh-empty sh-err" role="alert"><b>Your designs could not be read right now</b><p>' + esc(readError(err)) + '</p><div class="sh-empty-act"><button type="button" class="btn btn-primary btn-sm">Try again</button></div></div>');
    box.querySelector('button').onclick = function () { refresh(); };
    return box;
  }
  function alive() { return !!(ST.host && ST.host.isConnected && !ST.host.hidden); }

  /* ---------- Opening things ---------- */
  var TPL_SIZE_FALLBACK = {};
  /* The template gallery's size id for an editor size (same pixels), or 'all'. */
  function tplSize(ix, s) {
    if (!ix || !s) return 'all';
    var hit = ix.sizes.filter(function (x) { return x.w === s.w && x.h === s.h; })[0];
    return hit ? hit.id : 'all';
  }
  function toTemplates(c, size) {
    var done = function () {
      try { if (LE.templates && LE.templates.filter) LE.templates.filter({ size: size || 'all', cat: 'all', q: '' }); } catch (e) {}
      c.openPanel(P.templates ? 'templates' : 'design', { tab: 'gallery', size: size || 'all' });
    };
    need('templates').then(function () { return LE.templates.index ? LE.templates.index().then(function (ix) { ST.tplIx = ix; }, function () {}) : null; }).then(function () { done(); }, function () { c.openPanel('design', {}); });
  }
  /* A new design of this size, the editor on Templates filtered to it, and the size remembered for "For you". */
  function startSize(c, s) {
    remember({ size: { w: s.w, h: s.h, name: s.name }, cat: null });
    c.newDesign(s.w, s.h, s.name || 'Untitled design');
    var go = function (ix) { toTemplates(c, tplSize(ix || ST.tplIx, s)); };
    if (ST.tplIx) go(ST.tplIx);
    else need('templates').then(function () { return LE.templates.index(); }).then(function (ix) { ST.tplIx = ix; go(ix); }, function () { go(null); });
  }
  function openPhoto(c) { c.pickFiles('add'); }
  function removeBackground(c) {
    var f = c.E && c.E.file;
    if (!f) { c.pickFiles('add'); return; }
    var once = function () {
      f.removeEventListener('change', once);
      var t0 = Date.now(), iv = setInterval(function () {
        if (c.S.project && c.scene.layers().length) { clearInterval(iv); c.openPanel(P.cutout ? 'cutout' : 'background'); }
        else if (Date.now() - t0 > 20000) clearInterval(iv);
      }, 200);
    };
    f.addEventListener('change', once);
    c.pickFiles('add');
  }
  function customSize(c, w0, h0) {
    var body = c.h('<form class="sx-form"><div class="sx-wh"><label>Width<input class="sx-input" type="number" min="16" max="16000" value="' + (w0 || 1080) + '" required></label><span>×</span><label>Height<input class="sx-input" type="number" min="16" max="16000" value="' + (h0 || 1080) + '" required></label></div><p class="sx-note">Pixels. Up to 16 000 on a side.</p><button type="submit" class="btn btn-primary">Create</button></form>');
    body.onsubmit = function (e) {
      e.preventDefault();
      var ins = body.querySelectorAll('input');
      var w = c.clamp(Math.round(Number(ins[0].value) || 0), 16, 16000), hh = c.clamp(Math.round(Number(ins[1].value) || 0), 16, 16000);
      c.closeModal();
      startSize(c, { w: w, h: hh, name: 'Custom design' });
    };
    c.openModal('Custom <em>size</em>', body);
  }
  /* "Pick a size": every size as a card, grouped. */
  function sizeSheet(c) {
    var body = c.h('<div class="sh-sizes"></div>');
    var groups = [];
    c.SIZES.forEach(function (s) { var g = groups.filter(function (x) { return x[0] === s.group; })[0]; if (!g) groups.push(g = [s.group, []]); g[1].push(s); });
    groups.forEach(function (g) {
      var sec = c.h('<section class="sh-sizes-g"><h3>' + esc(g[0]) + '</h3><div class="sx-size-row"></div></section>');
      var row = sec.querySelector('.sx-size-row');
      g[1].forEach(function (s) {
        var b = c.h('<button type="button" class="sx-size-card" data-size="' + esc(s.id) + '">' + sizeArt(s.w, s.h, 92, 60) + '<b>' + esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + '</small></button>');
        b.onclick = function () { c.closeModal(); startSize(c, s); };
        row.appendChild(b);
      });
      body.appendChild(sec);
    });
    var cu = c.h('<button type="button" class="sx-size-card sh-size-custom" data-s="custom"><span class="sx-size-art">' + c.ic('plus') + '</span><b>Custom size</b><small>Any width × height</small></button>');
    cu.onclick = function () { c.closeModal(); customSize(c); };
    body.querySelector('.sx-size-row').appendChild(cu);
    c.openModal('Pick a <em>size</em>', body, { wide: true });
  }

  /* ---------- Search ---------- */
  var JOB_EXTRA = [
    { t: 'Fill a PDF form', k: 'form fields type pdf', href: 'panel=forms', sub: 'PDF Studio' },
    { t: 'Merge PDFs', k: 'combine join pdf files', href: 'panel=bulk&job=merge', sub: 'PDF Studio' },
    { t: 'Compress a PDF', k: 'smaller shrink size pdf', href: 'panel=bulk&job=compress', sub: 'PDF Studio' },
    { t: 'Scan with the camera', k: 'scan paper document camera ocr', href: 'panel=scan', sub: 'PDF Studio' },
    { t: 'Redact a PDF', k: 'black out hide private pdf', href: 'panel=security&job=redact', sub: 'PDF Studio' },
    { t: 'Sign a PDF', k: 'signature sign document draw type', href: 'panel=sign', sub: 'PDF Studio' },
    { t: 'Invoice or quote', k: 'bill invoice quote estimate receipt gst vat tax', href: 'panel=documents', sub: 'PDF Studio' }
  ];
  /* More words people type for the "What are you making?" jobs, by job id. */
  var JOB_WORDS = {
    class: 'many names class list bulk mail merge students school award every name certificate',
    shop: 'sale offer discount store business price'
  };
  function jobsIndex(c) {
    var out = [
      { type: 'job', t: 'Open a photo', k: 'edit picture upload image', sub: 'Design Studio', run: function () { openPhoto(c); } },
      { type: 'job', t: 'Remove a background', k: 'cut out cutout transparent background remover erase', sub: 'Design Studio', run: function () { removeBackground(c); } },
      { type: 'job', t: 'Custom size', k: 'width height pixels dimensions', sub: 'Design Studio', run: function () { customSize(c); } }
    ];
    JOB_EXTRA.forEach(function (j) { out.push({ type: 'job', t: j.t, k: j.k, sub: j.sub, run: function () { location.href = pdfUrl(j.href); } }); });
    /* The eight "What are you making?" jobs (le-studio-lazy.js START_TILES; tests/trust.test.js keeps the lists in step). */
    (LE.startTiles || []).forEach(function (t) {
      var id = t[0], pdf = t[1] === 'pdf';
      out.push({ type: 'job', t: t[2], k: t[3] + ' ' + id + ' ' + (JOB_WORDS[id] || ''), sub: pdf ? 'PDF Studio' : 'Design Studio', run: function () {
        if (pdf) { location.href = pdfUrl('start=' + id); return; }
        need('start').then(function () { LE.start.job(id); }, function () { c.toast('That did not download. Check your connection and try again.'); });
      } });
    });
    out.push({ type: 'job', t: 'Sneak peek kit', k: 'photographer wedding preview photos teaser', sub: 'Design Studio', run: function () {
      need('sneak').then(function () { LE.sneakPeek.open(c); }, function () { c.toast('That did not download. Check your connection and try again.'); });
    } });
    return out;
  }
  function sizesIndex(c) {
    return c.SIZES.map(function (s) { return { type: 'size', t: s.name, k: s.group + ' ' + s.id + ' ' + s.w + 'x' + s.h + ' ' + s.w + ' ' + s.h, sub: s.w + ' × ' + s.h, run: function () { startSize(c, s); } }; });
  }
  /* Small words that say nothing about what is wanted ("certificate for many names"). Kept when they are all there is. */
  var STOP = /^(a|an|the|for|of|and|or|to|in|on|with|my|me|i|some|make|want|need|new|create)$/;
  function words(q) {
    var all = String(q || '').toLowerCase().replace(/[×*]/g, 'x').split(/\s+/).filter(Boolean);
    var ws = all.filter(function (w) { return !STOP.test(w); });
    /* "invitations" finds "invitation": a plural s is dropped from longer words. */
    return (ws.length ? ws : all).map(function (w) { return w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; });
  }
  /* Each word counts on its own (any word may match). A result that matches more of the words ranks higher, then one
     whose title has them. it.n and it.th keep the matched words and title hits for ordering the groups. */
  function score(it, ws) {
    var title = it.t.toLowerCase(), hay = it.hay || (it.hay = (title + ' ' + (it.k || '')).toLowerCase()), s = 0, n = 0, th = 0;
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (hay.indexOf(w) < 0) continue;
      n++;
      if (title.indexOf(w) === 0) { s += 30; th++; }
      else if (title.indexOf(' ' + w) >= 0) { s += 22; th++; }
      else if (title.indexOf(w) >= 0) { s += 12; th++; }
      else s += 2;
    }
    if (!n) return -1;
    it.n = n; it.th = th;
    return n * 100 + s - Math.min(title.length, 40) / 40;
  }
  var CAPS = { design: 4, size: 4, job: 4, maker: 4, template: 5, tool: 4 };
  var ORDER = ['design', 'size', 'job', 'maker', 'template', 'tool'];
  /* Which group leads when their best results match equally well: your designs, sizes, jobs, then templates (a template
     named for the thing comes before a quick maker) and makers. */
  var LEAD = { design: 6, size: 5, job: 4, template: 3, maker: 2, tool: 1 };
  var LABEL = { design: 'Your designs', size: 'Sizes', job: 'Jobs', maker: 'Quick makers', template: 'Templates', tool: 'Tools' };
  /* Your designs in the search, from the small design cards (never the designs themselves). Read again after a change. */
  function designsIndex(c, ix, tick) {
    ST.designsDirty = false;
    if (!(LE.project && LE.project.list)) return;
    LE.project.list().then(function (list) {
      ix.design = list.map(function (p) {
        return { type: 'design', t: p.name || 'Untitled design', k: 'design my saved ' + (p.width ? p.width + 'x' + p.height : ''), sub: when(p.updatedAt) + (p.width ? ' · ' + p.width + ' × ' + p.height : ''), card: p, run: function () { return c.openProject(p.id); } };
      });
      tick();
    }, function () { ST.designsDirty = true; });
  }
  if (!d.__shDesigns) {
    d.__shDesigns = true;
    window.addEventListener('le-designs', function (e) {
      ST.designsDirty = true;
      /* The database answered after all (another tab let go): a list showing the error is drawn again. */
      if (e.detail && e.detail.type === 'ready' && alive() && ST.host.querySelector('.sh-err')) refresh();
    });
  }
  function ensureIndex(c) {
    var tick = function () { if (ST.onIndex) ST.onIndex(); };
    if (ST.idx) { if (ST.designsDirty) designsIndex(c, ST.idx, tick); return ST.idx; }
    var ix = ST.idx = { design: [], size: sizesIndex(c), job: jobsIndex(c), maker: [], template: [], tool: [] };
    /* Each source arrives when it can; a search already open is repainted by the caller through ST.onIndex. */
    designsIndex(c, ix, tick);
    /* The makers' names and words come from a small index (scripts/maker-thumbs.js), not from the forty makers' code; a
       result opens its maker, which downloads only that one. Without the index, every maker loads as before. */
    need('makers').then(function () {
      return fetch(root() + 'assets/data/makers-index.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return Array.isArray(j) && j.length ? j : LE.makers.ready(); }, function () { return LE.makers.ready(); });
    }).then(function (list) {
      ix.maker = list.map(function (m) { return { type: 'maker', t: m.name, k: (m.summary || '') + ' ' + (m.category || '') + ' ' + (m.keywords || []).join(' '), sub: m.category || 'Quick maker', id: m.id, run: function () { window.LEStudioMakers.open(m.id); } }; });
      tick();
    }, function () {});
    need('templates').then(function () { return LE.templates.index(); }).then(function (t) {
      ST.tplIx = t;
      ix.template = t.templates.map(function (x) {
        var s = t.byId[x.size];
        return { type: 'template', t: x.name, k: [x.style, x.brand, s.name, s.group, x.cats.join(' '), x.tags.join(' '), x.ultra ? 'signature luxury premium' : ''].join(' '), sub: s.name + ' · ' + x.w + ' × ' + x.h, tpl: x, run: function () { LE.templates.apply(x.id); } };
      });
      tick();
    }, function () {});
    fetch(root() + 'assets/data/search.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
      if (!Array.isArray(j)) return;
      ix.tool = j.filter(function (p) { return p && p[0] && p[1] && !/^studio\/?$/.test(p[1]); }).map(function (p) { return { type: 'tool', t: p[0], k: (p[2] || '') + ' ' + (p[3] || ''), sub: p[2] || 'Tool page', run: function () { location.href = root() + p[1]; } }; });
      tick();
    }).catch(function () {});
    return ix;
  }
  function runSearch(c, q) {
    var ix = ensureIndex(c), ws = words(q), out = [];
    var m = String(q).toLowerCase().match(/^\s*(\d{2,5})\s*[x×*]\s*(\d{2,5})\s*(px)?\s*$/);
    if (m) {
      var w = c.clamp(+m[1], 16, 16000), hh = c.clamp(+m[2], 16, 16000);
      out.push({ type: 'size', t: 'Create a ' + w + ' × ' + hh + ' design', sub: 'Custom size', run: function () { startSize(c, { w: w, h: hh, name: 'Custom design' }); } });
    }
    if (!ws.length) return out;
    /* Groups stay together; the group whose best result matches the most words (then the most title words) comes first. */
    var groups = ORDER.map(function (k) {
      var hits = [];
      ix[k].forEach(function (it) { var s = score(it, ws); if (s >= 0) hits.push([s, it]); });
      hits.sort(function (a, b) { return b[0] - a[0]; });
      var top = hits[0] && hits[0][1];
      /* Tool pages leave the studio, so they always come last. */
      return { k: k, hits: hits, rank: !top ? -1 : k === 'tool' ? 0 : top.n * 100 + top.th * 10 + LEAD[k] };
    });
    groups.sort(function (a, b) { return b.rank - a.rank; });
    groups.forEach(function (g) {
      var k = g.k, hits = g.hits;
      hits.slice(0, CAPS[k]).forEach(function (x) { out.push(x[1]); });
      /* More designs match than the search shows: the last row opens Your designs with the find field filled in. */
      if (k === 'design' && hits.length > CAPS[k]) {
        var qq = String(q).trim();
        out.push({ type: 'design', more: true, t: 'See all ' + hits.length + ' designs named “' + qq + '”', sub: 'Your designs', run: function () { ST.findQ = qq; ST.view = 'designs'; render(c, ST.host, { keepView: true }); } });
      }
    });
    return out;
  }

  function wireSearch(c, wrap) {
    var input = wrap.querySelector('input'), list = wrap.querySelector('.sh-results'), live = wrap.querySelector('.sh-live');
    var items = [], active = -1;
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function setActive(i) {
      var rows = list.querySelectorAll('[role=option]');
      if (!rows.length) return;
      active = (i + rows.length) % rows.length;
      [].forEach.call(rows, function (r, k) { r.setAttribute('aria-selected', k === active ? 'true' : 'false'); });
      input.setAttribute('aria-activedescendant', rows[active].id);
      rows[active].scrollIntoView({ block: 'nearest' });
    }
    function pick(i) {
      var it = items[i];
      if (!it) return;
      /* A design: its row answers like a card (ring, then a bar past 150 ms) while the design is read. */
      var row = it.card && P._opening ? list.querySelector('#sh-r-' + i) : null;
      if (row) {
        P._opening(row, it.run, { name: it.t, fail: function (err) { if (err && err.gone) { dropById(it.card.id); ST.designsDirty = true; } } }).then(function () { if (alive()) { close(); input.value = ''; } });
        return;
      }
      close(); input.value = '';
      try { it.run(); } catch (e) { c.toast('That did not open.'); }
    }
    function paint() {
      var q = input.value.trim();
      items = runSearch(c, q);
      if (!q) { close(); return; }
      var html = '', last = '';
      items.forEach(function (it, i) {
        var g = it.type === 'size' && /^Create/.test(it.t) ? 'Create' : LABEL[it.type];
        if (g !== last) { html += '<li class="sh-group" role="presentation">' + esc(g) + '</li>'; last = g; }
        var thumb = it.tpl ? '<span class="sh-r-art"><img alt="" loading="lazy" src="' + root() + 'assets/data/templates/gallery/previews/' + esc(it.tpl.id) + '.webp' + (it.tpl.rev ? '?v=' + esc(it.tpl.rev) : '') + '"></span>'
          : it.card ? '<span class="sh-r-art">' + (it.card.thumb ? '<img alt="" decoding="async" src="' + thumbUrl(it.card) + '">' : ic('folder')) + '</span>'
          : it.more ? '<span class="sh-r-ic">' + ic('folder') + '</span>'
          : '<span class="sh-r-ic">' + ic(it.type === 'size' ? 'size' : it.type === 'job' ? 'job' : it.type === 'maker' ? 'wand' : 'tool') + '</span>';
        html += '<li id="sh-r-' + i + '" role="option" aria-selected="false" data-i="' + i + '" class="sh-r">' + thumb + '<span class="sh-r-t"><b>' + esc(it.t) + '</b><small>' + esc(it.sub || '') + '</small></span>' + ic('arrow', 'sh-ic sh-r-go') + '</li>';
      });
      if (!items.length) html = '<li class="sh-none" role="presentation">Nothing found for “' + esc(q) + '”. Try “Instagram post”, “invoice” or “1200 x 628”.</li>';
      list.innerHTML = html;
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      live.textContent = items.length ? items.length + ' results' : 'No results';
      if (items.length) setActive(0);
    }
    ST.onIndex = function () { if (d.activeElement === input && input.value.trim()) paint(); };
    input.addEventListener('focus', function () { ensureIndex(c); if (input.value.trim()) paint(); });
    input.addEventListener('input', paint);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) paint(); else setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') { if (active >= 0 && !list.hidden) { e.preventDefault(); pick(active); } }
      else if (e.key === 'Escape') { if (input.value || !list.hidden) { e.preventDefault(); e.stopPropagation(); input.value = ''; close(); } }
    });
    list.addEventListener('mousemove', function (e) { var r = e.target.closest('[role=option]'); if (r && +r.getAttribute('data-i') !== active) setActive(+r.getAttribute('data-i')); });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });   /* keep the focus in the field */
    list.addEventListener('click', function (e) { var r = e.target.closest('[role=option]'); if (r) pick(+r.getAttribute('data-i')); });
    input.addEventListener('blur', function () { setTimeout(close, 120); });
    wrap.querySelector('.sh-kbd').onclick = function () { input.focus(); };
    return input;
  }
  /* "/" focuses the search while the home is showing (one listener for the page). */
  if (!d.__shSlash) {
    d.__shSlash = true;
    d.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !alive()) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      var i = ST.host.querySelector('.sh-search input');
      if (i) { e.preventDefault(); e.stopImmediatePropagation(); i.focus(); }
    }, true);
  }

  /* ---------- Starts ---------- */
  function starts(c) {
    var coarse = c.coarse && c.coarse();
    return [
      { id: 'open', s: 'open', icon: 'photo', t: 'Open a photo', l: "Edit, cut out, post", primary: true, help: 'home.start.open', run: function () { openPhoto(c); } },
      { id: 'social', s: 'sizes', icon: 'tpl', t: 'Social post', l: 'Pick a size', help: 'home.start.social', run: function () { sizeSheet(c); } },
      { id: 'cutout', s: 'cutout', icon: 'cut', t: 'Remove a background', l: 'One tap', help: 'home.start.cutout', run: function () { removeBackground(c); } },
      { id: 'invoice', icon: 'doc', t: 'Invoice or quote', l: 'Tax worked out', help: 'home.start.invoice', href: pdfUrl('panel=documents') },
      { id: 'sign', icon: 'sign', t: 'Sign a PDF', l: 'Draw, type or upload', help: 'home.start.sign', href: pdfUrl('panel=sign') },
      { id: 'custom', s: 'custom', icon: 'plus', t: 'Custom size', l: 'Any width × height', help: 'home.start.custom', run: function () { customSize(c); } }
    ];
  }
  function startsHtml(c) {
    return starts(c).map(function (s) {
      var inner = '<span class="sh-start-ic">' + ic(s.icon) + '</span><b>' + esc(s.t) + '</b><small>' + esc(s.l) + '</small>';
      var cls = 'sh-start' + (s.primary ? ' is-primary' : '');
      var help = ' data-le-help="' + s.help + '" data-le-help-at="none"';
      return s.href ? '<a class="' + cls + '" href="' + esc(s.href) + '" data-start="' + s.id + '"' + help + '>' + inner + '</a>'
        : '<button type="button" class="' + cls + '" data-start="' + s.id + '"' + (s.s ? ' data-s="' + s.s + '"' : '') + help + '>' + inner + '</button>';
    }).join('');
  }

  /* ---------- Your designs ---------- */
  function businessDocs() {
    var out = [];
    try {
      var raw = JSON.parse(localStorage.getItem('le-documents-v1') || 'null');
      ((raw && raw.drafts) || []).slice(0, 40).forEach(function (x) {
        if (!x || typeof x !== 'object') return;
        var kind = String(x.kind || 'invoice').replace(/-/g, ' '), who = x.buyer && x.buyer.name ? String(x.buyer.name) : '';
        out.push({ kind: 'doc', id: String(x.id || ''), name: (kind.charAt(0).toUpperCase() + kind.slice(1)) + (x.number ? ' ' + x.number : '') + (who ? ' · ' + who : ''), updatedAt: Number(x.updated) || 0 });
      });
    } catch (e) {}
    return out;
  }
  /* Saved designs and business documents, newest first. Rejects when the designs cannot be read (the lists say so,
     with Try again: an error must never look like "you have no designs"). */
  function designs() {
    var docs = businessDocs();
    return (LE.project && LE.project.list ? LE.project.list() : Promise.resolve([])).then(function (list) {
      return list.map(function (p) { p.kind = p.kind === 'pdf' ? 'pdf' : 'design'; return p; }).concat(docs).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    });
  }
  var descN = 0;
  function cardHtml(p) {
    var ratio = p.width && p.height ? Math.max(0.5, Math.min(2.2, p.width / p.height)) : 1;
    var meta = when(p.updatedAt) + (p.pages > 1 ? ' · ' + p.pages + ' pages' : '');
    var did = 'sh-dd-' + (++descN);   /* the date and pages are read with the card's name */
    return '<div class="sh-card sh-design" role="listitem" data-id="' + esc(p.id) + '" data-kind="' + p.kind + '">' +
      (p.kind === 'doc' ? '<a class="sh-card-art is-doc" href="' + esc(pdfUrl('panel=documents')) + '" aria-label="Open ' + esc(p.name) + '" aria-describedby="' + did + '">' + ic('doc', 'sh-ic sh-ic-lg') + '</a>'
        : '<button type="button" class="sh-card-art" aria-label="Open ' + esc(p.name) + '" aria-describedby="' + did + '"><span class="sh-ph" style="aspect-ratio:' + ratio.toFixed(3) + '"></span></button>') +
      '<b title="' + esc(p.name) + '">' + esc(p.name) + '</b><small id="' + did + '">' + esc(meta) + '</small>' +
      (p.kind === 'doc' ? '' : '<button type="button" class="sh-more" aria-label="More for ' + esc(p.name) + '" aria-haspopup="menu">' + ic('more') + '</button>') + '</div>';
  }
  /* Many cards at once: one parse for the whole list (a few hundred cards draw in one frame), then each is wired.
     o.eager: the home row (six cards that scroll sideways) loads its pictures at once. */
  function designCards(c, list, o) {
    var box = d.createElement('div'), frag = d.createDocumentFragment();
    box.innerHTML = list.map(cardHtml).join('');
    var kids = [].slice.call(box.children);
    for (var i = 0; i < kids.length; i++) frag.appendChild(wireCard(c, list[i], kids[i], o));
    return frag;
  }
  function wireCard(c, p, card, o) {
    var isDoc = p.kind === 'doc' || p.kind === 'pdf';
    var art = card.querySelector('.sh-card-art');
    if (p.kind !== 'doc') {
      /* The card is a fixed 4:3 box with a placeholder in the design's own shape: the picture fades in over it, nothing moves. */
      if (p.thumb) lazyThumb(art, p.thumb, function () { var ph = art.querySelector('.sh-ph'); if (ph) ph.remove(); }, !!(o && o.eager));
      else if (isDoc) art.classList.add('is-doc');
      art.onclick = function () { openCard(c, p, card); };
      var more = card.querySelector('.sh-more');
      if (more) more.onclick = function (e) { e.stopPropagation(); designMenu(c, p, more, card); };
    }
    card.__name = String(p.name || '').toLowerCase();
    return card;
  }
  function refresh() { if (alive()) render(ST.c, ST.host, { keepView: true }); }
  function visibleSibling(el, dir) {
    var n = el[dir];
    while (n && (n.hidden || !n.classList.contains('sh-design'))) n = n[dir];
    return n;
  }
  /* A card leaves (deleted here or in another tab). The grid counts again; the home row takes the next design to stay at
     six (or hides when none is left); with focus, the next card (or the one before, or the find field) gets it. */
  function dropCard(card, focus) {
    var box = card && card.parentNode;
    ST.designsDirty = true;
    if (!box) { refresh(); return; }
    var near = visibleSibling(card, 'nextElementSibling') || visibleSibling(card, 'previousElementSibling');
    card.remove();
    if (ST.view === 'home') refillRow(box);
    else if (!box.querySelector('.sh-design')) { refresh(); return; }
    else if (ST.onCount) ST.onCount();
    if (focus) {
      var to = near ? near.querySelector('.sh-card-art') : ST.host.querySelector('.sh-find input') || ST.host.querySelector('.sh-main');
      if (to) to.focus();
    }
  }
  function dropById(id) {
    if (!alive()) return;
    [].forEach.call(ST.host.querySelectorAll('.sh-design'), function (el) { if (el.getAttribute('data-id') === id) dropCard(el); });
  }
  function refillRow(row) {
    var sec = row.closest('.sh-designs-sec');
    designs().then(function (list) {
      if (!row.isConnected || !sec) return;
      var shown = {}, n = 0;
      [].forEach.call(row.querySelectorAll('.sh-design'), function (el) { shown[el.getAttribute('data-id')] = 1; n++; });
      var add = list.filter(function (p) { return !shown[p.id]; }).slice(0, Math.max(0, 6 - n));
      if (add.length) row.appendChild(designCards(ST.c, add, { eager: true }));
      if (!row.querySelector('.sh-design')) sec.hidden = true;
      var more = sec.querySelector('.sh-link');
      if (more) more.hidden = list.length <= 6;
    }, function () {});
  }
  function designMenu(c, p, anchor, card) {
    var m = c.h('<div class="sx-menu"><button type="button" data-a="open">' + c.ic('projects') + 'Open</button><button type="button" data-a="rename">' + c.ic('text') + 'Rename</button><button type="button" data-a="dup">' + c.ic('copy') + 'Duplicate</button><button type="button" data-a="export">' + c.ic('share') + 'Download</button><hr><button type="button" data-a="del" class="is-danger">' + c.ic('trash') + 'Delete</button></div>');
    m.onclick = function (e) {
      var b = e.target.closest('[data-a]');
      if (!b) return;
      var a = b.getAttribute('data-a');
      c.closePop();
      if (a === 'open') { if (card) openCard(c, p, card); else c.openProject(p.id); }
      else if (a === 'rename') {
        var form = c.h('<form class="sx-form"><label>Name<input class="sx-input" maxlength="120" value="' + c.esc(p.name) + '"></label><button type="submit" class="btn btn-primary">Rename</button></form>');
        form.onsubmit = function (e2) {
          e2.preventDefault();
          var v = form.querySelector('input').value.trim() || p.name;
          c.closeModal();
          LE.project.rename(p.id, v).then(function (nm) {
            if (!card || !card.isConnected || nm == null) { refresh(); return; }
            /* The card is renamed where it is: no redraw, no thumbnail decoded again. */
            p.name = nm; card.__name = nm.toLowerCase(); ST.designsDirty = true;
            var b = card.querySelector('b'); b.textContent = nm; b.title = nm;
            card.querySelector('.sh-card-art').setAttribute('aria-label', 'Open ' + nm);
            if (anchor) anchor.setAttribute('aria-label', 'More for ' + nm);
            if (ST.onCount) ST.onCount();
            /* The dialog's opener (a menu item) is gone: the focus goes back to this card's menu button. */
            if (anchor && anchor.isConnected && (!d.activeElement || d.activeElement === d.body)) anchor.focus();
          }, function (err) { c.toast(err.message || 'That design could not be renamed.'); });
        };
        c.openModal('Rename <em>design</em>', form);
      } else if (a === 'dup') {
        LE.project.duplicate(p.id).then(function (doc) { return LE.project.card ? LE.project.card(doc.id) : null; }).then(function (cp) {
          c.toast('Duplicated');
          ST.designsDirty = true;
          if (!cp || !card || !card.isConnected) { refresh(); return; }
          /* The copy's card goes in where you are: next to its design in the grid (the find text, the scroll and the
             focus stay), first in the home row (newest first, still six). */
          cp.kind = cp.kind === 'pdf' ? 'pdf' : 'design';
          var box = card.parentNode, home = ST.view === 'home';
          box.insertBefore(designCards(c, [cp], { eager: home }), home ? box.firstChild : card);
          if (home) {
            var all = box.querySelectorAll('.sh-design');
            if (all.length > 6) all[all.length - 1].remove();
            var sec = box.closest('.sh-designs-sec'), more = sec && sec.querySelector('.sh-link');
            if (more) more.hidden = false;
          } else if (ST.onCount) ST.onCount();
        }, function (err) { c.toast(err.message || 'That design could not be duplicated.'); });
      }
      else if (a === 'export') {
        c.exportProject({ id: p.id, thumb: p.thumb });
      } else if (a === 'del') {
        var body = c.h('<div class="sx-form"><p>Delete “' + c.esc(p.name) + '” and its version history from this device? Photos used by other designs are kept.</p><div class="sx-row-end"><button type="button" class="btn btn-ghost" data-n>Cancel</button><button type="button" class="btn btn-danger" data-y>Delete</button></div></div>');
        body.querySelector('[data-n]').onclick = c.closeModal;
        body.querySelector('[data-y]').onclick = function () {
          c.closeModal();
          LE.project.remove(p.id).then(function () { try { if (localStorage.getItem('le-studio-last') === p.id) localStorage.removeItem('le-studio-last'); } catch (err) {} c.toast('Deleted'); if (card && card.isConnected) dropCard(card, true); else refresh(); }, function (err) { c.toast(err.message || 'That design could not be deleted.'); });
        };
        c.openModal('Delete <em>design?</em>', body);
      }
    };
    c.openPop(anchor, m, { cls: 'sx-pop-menu' });
  }

  /* ---------- Templates ---------- */
  function activeSeason(ix) {
    var n = new Date(), md = ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
    return (ix.seasons || []).filter(function (s) { return s.from <= s.to ? (md >= s.from && md <= s.to) : (md >= s.from || md <= s.to); })[0] || null;
  }
  function chipsFor(ix) {
    var m = mem(), season = activeSeason(ix);
    var catName = function (id) { var x = (ix.cats || ix.categories || []).filter(function (k) { return k.id === id; })[0]; return x ? x.name : id; };
    var has = function (t, list) { return list.some(function (k) { return t.cats.indexOf(k) >= 0; }); };
    var list = [
      { id: 'foryou', label: 'For you', f: function (t) {
        if (m.size) { var sid = tplSize(ix, m.size); if (sid !== 'all') return t.size === sid; }
        if (m.cat) return t.cats.indexOf(m.cat) >= 0;
        return season ? t.feat || t.cats.indexOf(season.cat) >= 0 || t.ultra : t.feat || t.ultra;
      } },
      { id: 'ig', label: 'Instagram', f: function (t) { return t.size === 'ig-post' || t.size === 'ig-portrait'; } },
      { id: 'stories', label: 'Stories', f: function (t) { return t.size === 'story'; } }
    ];
    if (season) list.push({ id: 'season', label: catName(season.cat).replace(/ &.*$/, ''), f: function (t) { return t.cats.indexOf(season.cat) >= 0; } });
    list.push({ id: 'business', label: 'Business', f: function (t) { return has(t, ['corporate', 'sale', 'launch', 'hiring', 'finance']); } });
    list.push({ id: 'invites', label: 'Invitations', f: function (t) { return has(t, ['invitations', 'wedding', 'party']); } });
    list.push({ id: 'print', label: 'Print', f: function (t) { var s = ix.byId[t.size]; return !!s && s.group === 'Print'; } });
    return list;
  }
  function tplCard(c, t, ix) {
    var s = ix.byId[t.size];
    var b = h('<button type="button" class="sh-card sh-tpl" data-tpl="' + esc(t.id) + '" aria-label="' + esc(t.name + ', ' + s.name + ' ' + t.w + ' by ' + t.h) + '"><span class="sh-card-art"><img alt="" loading="lazy" decoding="async" width="' + t.w + '" height="' + t.h + '" src="' + root() + 'assets/data/templates/gallery/previews/' + esc(t.id) + '.webp' + (t.rev ? '?v=' + esc(t.rev) : '') + '"></span><b>' + esc(t.name) + '</b></button>');
    b.onclick = function () { b.classList.add('is-busy'); remember({ cat: t.cats[0] || null, size: { w: t.w, h: t.h, name: s.name } }); LE.templates.apply(t.id).then(function () { b.classList.remove('is-busy'); }); };
    return b;
  }
  function fillTemplates(c, sec, limit) {
    var row = sec.querySelector('.sh-row'), chipsEl = sec.querySelector('.sh-chips'), ix = ST.tplIx;
    if (!ix) return;
    var chips = chipsFor(ix);
    chipsEl.innerHTML = chips.map(function (k) { return '<button type="button" class="sh-chip" data-chip="' + k.id + '" aria-pressed="' + (k.id === ST.chip) + '">' + esc(k.label) + '</button>'; }).join('');
    function draw() {
      var k = chips.filter(function (x) { return x.id === ST.chip; })[0] || chips[0];
      var list = ix.templates.filter(k.f);
      if (!list.length) list = ix.templates.filter(function (t) { return t.ultra; });
      /* Featured first (rank order), then the signature pieces, then the rest. */
      list = list.filter(function (t) { return t.feat; }).sort(function (a, b) { return a.feat - b.feat; })
        .concat(list.filter(function (t) { return !t.feat && t.ultra; }), list.filter(function (t) { return !t.feat && !t.ultra; }));
      if (limit) list = list.slice(0, limit);
      row.innerHTML = '';
      list.forEach(function (t) { row.appendChild(tplCard(c, t, ix)); });
      [].forEach.call(chipsEl.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-chip') === k.id); });
    }
    chipsEl.onclick = function (e) { var b = e.target.closest('[data-chip]'); if (!b) return; ST.chip = b.getAttribute('data-chip'); draw(); };
    draw();
  }

  /* ---------- The page ---------- */
  function navHtml(view) {
    var it = function (id, icon, label, extra) { return '<button type="button" class="sh-nav-it" data-view="' + id + '"' + (view === id ? ' aria-current="page"' : '') + ' title="' + esc(label) + '">' + ic(icon) + '<span>' + esc(label) + '</span></button>'; };
    return '<nav class="sh-side" aria-label="Home">' + it('home', 'home', 'Home') + it('templates', 'tpl', 'Templates') + it('makers', 'wand', 'Quick makers') + it('designs', 'folder', 'Your designs') +
      '<span class="sh-nav-h">Studios</span>' +
      '<button type="button" class="sh-nav-it" title="Design Studio" data-act="photo">' + ic('photo') + '<span>Design Studio</span></button>' +
      '<a class="sh-nav-it" href="' + esc(pdfUrl()) + '" title="PDF Studio">' + ic('doc') + '<span>PDF Studio</span></a>' +
      '<span class="sh-nav-h">On this device</span>' +
      '<a class="sh-nav-it" href="' + root() + 'brand-kit/" title="Brand kit">' + ic('layers') + '<span>Brand kit</span></a>' +
      '<button type="button" class="sh-nav-it" data-act="privacy" title="Privacy proof">' + ic('shield') + '<span>Privacy proof</span></button>' +
      '<button type="button" class="sh-nav-it sh-nav-quiet" data-s="import" title="A design pack (.jepack) holds the design and its photos in one file">' + ic('file') + '<span>Open a design pack</span></button>' +
      /* Powered by Evergrow (withevergrow.com), in a new tab so the studio stays open. */
      '<a class="sh-nav-it sh-nav-eg" href="https://withevergrow.com/" target="_blank" rel="noopener" title="Powered by Evergrow: get your business recommended on ChatGPT"><img class="sh-ic" data-src="' + root() + 'assets/img/evergrow/evergrow-mark-64.webp" width="18" height="18" alt="" decoding="async"><span>Powered by Evergrow</span></a></nav>';
  }
  function searchHtml() {
    return '<div class="sh-search" data-le-help="home.search" data-le-help-at="none"><label class="sh-search-box">' + ic('search', 'sh-ic sh-search-ic') +
      '<input type="text" role="combobox" aria-expanded="false" aria-controls="sh-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Try “Instagram post” or “invoice”…" aria-label="Search sizes, templates, makers, tools and jobs">' +
      '<button type="button" class="sh-kbd" tabindex="-1" aria-hidden="true">/</button></label>' +
      '<ul class="sh-results" id="sh-list" role="listbox" aria-label="Results" hidden></ul><span class="sh-live" role="status" aria-live="polite"></span></div>';
  }
  function secHead(title, id, linkText, view) {
    return '<div class="sh-sec-head"><h2 id="' + id + '">' + esc(title) + '</h2>' + (linkText ? '<button type="button" class="sh-link" data-view="' + view + '">' + esc(linkText) + '</button>' : '') + '</div>';
  }

  function render(c, host, o) {
    o = o || {};
    /* The studio asks for the start screen twice while it boots; the second call must not throw away the first (focus, typing). */
    if (!o.keepView && ST.host === host && host.firstChild && host.firstChild.classList && host.firstChild.classList.contains('sh') && alive()) return;
    ST.at = Date.now();
    if (ST.host && ST.host !== host) release();
    release();
    ST.c = c; ST.host = host; ST.onCount = null;
    if (!o.keepView) ST.view = 'home';
    var view = ST.view;
    host.innerHTML = '<div class="sh" data-sh="' + view + '">' + navHtml(view) + '<main class="sh-main sx-start-inner" id="sh-main" tabindex="-1"></main></div>';
    var main = host.querySelector('.sh-main');
    host.querySelector('.sh').addEventListener('click', onNav);
    /* The Evergrow mark is not part of opening the studio: it loads once the page is idle. */
    var egImg = host.querySelector('.sh-nav-eg img[data-src]');
    if (egImg) { var egGo = function () { if (egImg.hasAttribute('data-src')) { egImg.src = egImg.getAttribute('data-src'); egImg.removeAttribute('data-src'); } }; if (window.requestIdleCallback) window.requestIdleCallback(egGo, { timeout: 3000 }); else setTimeout(egGo, 1500); }
    wireStarts(c, host);
    if (view === 'home') drawHome(c, main);
    else drawView(c, main, view);
    /* The side items that act: Design Studio, privacy proof, a design pack. */
    [].forEach.call(host.querySelectorAll('[data-act]'), function (b) {
      b.onclick = function () { var a = b.getAttribute('data-act'); if (a === 'photo') openPhoto(c); else if (a === 'privacy') c.cmd('trustPanel'); };
    });
    var imp = host.querySelector('[data-s="import"]');
    if (imp) imp.onclick = function () { c.pickFiles('project'); };
  }
  function onNav(e) {
    var b = e.target.closest('[data-view]');
    if (!b || !b.closest('.sh')) return;
    var v = b.getAttribute('data-view');
    if (!/^(home|templates|makers|designs)$/.test(v)) return;
    e.preventDefault();
    ST.view = v;
    render(ST.c, ST.host, { keepView: true });
    var m = ST.host.querySelector('.sh-main');
    if (m) { m.scrollTop = 0; ST.host.scrollTop = 0; }
  }
  function wireStarts(c, host) {
    var map = {};
    starts(c).forEach(function (s) { map[s.id] = s; });
    if (host.__shStart) host.removeEventListener('click', host.__shStart);   /* one listener per host, however often the home is redrawn */
    host.__shStart = function (e) {
      var b = e.target.closest('[data-start]');
      if (!b || !host.contains(b)) return;
      var s = map[b.getAttribute('data-start')];
      if (s && s.run) { e.preventDefault(); s.run(); }
    };
    host.addEventListener('click', host.__shStart);
  }

  /* Six cards' worth of skeleton, the same boxes as the cards that replace them (nothing below moves when they arrive). */
  var TPL_SKEL = new Array(7).join('<span class="sh-card sh-skel sh-tpl-skel" aria-hidden="true"><span class="sh-card-art"></span><b>&nbsp;</b></span>');
  function drawHome(c, main) {
    /* The Your designs row is drawn at its final size before the cards arrive when the last visit had designs (placeholder
       cards in the same boxes), so the templates below it never jump. */
    var known = knownDesigns(), skel = known ? Math.min(6, known) : 0;
    main.innerHTML = '<h1>What are you making?</h1>' + '<div class="sh-resume" hidden></div>' + searchHtml() +
      '<section class="sh-sec sh-starts-sec" aria-label="Start"><div class="sh-starts">' + startsHtml(c) + '</div></section>' +
      '<section class="sh-sec sh-designs-sec" aria-labelledby="sh-h-designs"' + (skel ? '' : ' hidden') + '>' + secHead('Your designs', 'sh-h-designs', 'See all', 'designs') +
        '<div class="sh-row sh-designs-row"' + (skel ? ' aria-busy="true"' : '') + '>' + skelCards(skel) + '</div></section>' +
      '<section class="sh-sec sh-tpl-sec" aria-labelledby="sh-h-tpl">' + secHead('Templates for this week', 'sh-h-tpl', 'All', 'templates') + '<div class="sh-chips" role="group" aria-label="Template groups"></div><div class="sh-row sh-tpl-row" aria-busy="true">' + TPL_SKEL + '</div></section>' +
      '<div class="sx-start-sec mk-start le-load-stub" aria-busy="true"><div class="sx-sec-head"><h2>Quick makers</h2></div><div class="mk-row-cards"><span class="skel skel-cards"></span></div></div>';
    wireSearch(c, main.querySelector('.sh-search'));
    var dsec = main.querySelector('.sh-designs-sec'), drow = dsec.querySelector('.sh-row'), dmore = dsec.querySelector('.sh-link');
    if (dmore && known != null && known <= 6) dmore.hidden = true;
    designs().then(function (list) {
      if (!alive() || ST.view !== 'home' || !dsec.isConnected) return;
      drow.innerHTML = '';
      drow.removeAttribute('aria-busy');
      if (!list.length) { dsec.hidden = true; return; }
      if (c.coach) c.coach('off');
      dsec.hidden = false;
      drow.setAttribute('role', 'list');
      drow.setAttribute('aria-label', 'Your designs');
      drow.appendChild(designCards(c, list.slice(0, 6), { eager: true }));
      if (dmore) dmore.hidden = list.length <= 6;
      resumeCard(c, main.querySelector('.sh-resume'), list);
    }, function (err) {
      if (!alive() || ST.view !== 'home' || !dsec.isConnected) return;
      /* Never hidden on an error: the person is told their designs are safe, with Try again. */
      drow.hidden = true;
      if (dmore) dmore.hidden = true;
      dsec.hidden = false;
      dsec.appendChild(errorBox(err));
    });
    /* The template row waits until the studio is idle (docs/LOADING.md: few requests before it is interactive); it no longer
       waits a further 1.2 s, as it is the largest picture on the start screen. */
    new Promise(function (res) { idle(res); }).then(function () { return need('templates'); }).then(function () { return LE.templates.index(); }).then(function (ix) {
      ST.tplIx = ix;
      if (!alive() || ST.view !== 'home') return;
      var sec = main.querySelector('.sh-tpl-sec');
      sec.querySelector('.sh-link').textContent = 'All ' + ix.templates.length;
      sec.querySelector('.sh-row').removeAttribute('aria-busy');
      fillTemplates(c, sec, 6);
    }, function () { var s = main.querySelector('.sh-tpl-sec'); if (s) s.hidden = true; });
    /* The makers row: a skeleton now, the cards when le-studio-makers.js arrives (it replaces the stub itself). */
    if (M && M.loaded && M.loaded('makers') && window.LEStudioMakers && LEStudioMakers.fillStart) LEStudioMakers.fillStart(c, ST.host);
    else idle(function () { need('makers').catch(function () { var s = main.querySelector('.mk-start'); if (s) s.remove(); }); });
  }

  /* The last design, one click away (a landing-page link opens the studio on this start screen, docs/HANDOFF.md "Fresh canvas"). */
  function resumeCard(c, box, list) {
    var last = null;
    try { last = localStorage.getItem('le-studio-last'); } catch (e) {}
    var p = last && list.filter(function (x) { return x.id === last && x.kind === 'design'; })[0];
    if (!box || !p) return;
    box.innerHTML = '<button type="button" class="sh-resume-btn" data-id="' + esc(p.id) + '">' + ic('folder', 'sh-ic') +
      '<span><small>Continue your last design</small><b>' + esc(p.name) + '</b></span>' + ic('arrow', 'sh-ic sh-resume-go') + '</button>' +
      '<button type="button" class="sh-link sh-resume-all" data-view="designs">All your designs</button>';
    box.hidden = false;
    box.querySelector('.sh-resume-btn').onclick = function () { openCard(c, p, box); };
  }
  function drawView(c, main, view) {
    var title = { templates: 'Templates', makers: 'Quick makers', designs: 'Your designs' }[view];
    main.innerHTML = '<div class="sh-view-head"><h1>' + title + '</h1></div><div class="sh-view-body"></div>';
    var body = main.querySelector('.sh-view-body');
    if (view === 'designs') {
      /* Cards come from the small design index (name, size, date, thumbnail). Thumbnails decode as they scroll into view;
         a design itself is read only when it is opened. The field filters by name as you type. */
      /* The find row and placeholder cards are drawn at once (the find field waits, disabled), so nothing moves when the
         cards arrive. A search on the home can open this view with the find field filled in (ST.findQ). */
      var known = knownDesigns(), q0 = ST.findQ || '';
      ST.findQ = null;
      body.innerHTML = '<div class="sh-find"' + (known === 0 && !q0 ? ' hidden' : '') + '><label class="sh-search-box sh-find-box">' + ic('search', 'sh-ic sh-search-ic') + '<input type="search" placeholder="Find a design by name" aria-label="Find a design by name" autocomplete="off" spellcheck="false" enterkeyhint="go" disabled></label><span class="sh-find-n" role="status" aria-live="polite"></span></div>' +
        '<div class="sh-grid sh-designs-row" aria-busy="true">' + skelCards(known == null ? 6 : Math.min(known, 12)) + '</div>';
      var input0 = body.querySelector('.sh-find input');
      input0.value = q0;
      designs().then(function (list) {
        if (!alive() || ST.view !== 'designs' || !body.isConnected) return;
        var g = body.querySelector('.sh-grid');
        g.innerHTML = '';
        g.removeAttribute('aria-busy');
        if (!list.length) {
          body.innerHTML = '<div class="sh-empty"><b>Nothing here yet</b><p>Designs you make are saved on this device and appear here.</p><div class="sh-empty-act"><button type="button" class="btn btn-primary btn-sm" data-e="start">Start a design</button><button type="button" class="btn btn-ghost btn-sm" data-e="tpl">Browse templates</button></div></div>';
          body.querySelector('[data-e=start]').onclick = function () { sizeSheet(c); };
          body.querySelector('[data-e=tpl]').onclick = function () { ST.view = 'templates'; refresh(); };
          return;
        }
        g.setAttribute('role', 'list');
        g.setAttribute('aria-label', 'Your designs');
        g.appendChild(designCards(c, list));
        var find = body.querySelector('.sh-find'), input = input0, out = find.querySelector('.sh-find-n'), none = null;
        var clear = function () { input.value = ''; count(); input.focus(); };
        var count = ST.onCount = function () {
          var ws = words(input.value), all = g.querySelectorAll('.sh-design'), n = 0;
          [].forEach.call(all, function (el) { var on = !ws.length || ws.every(function (w) { return el.__name.indexOf(w) >= 0; }); el.hidden = !on; if (on) n++; });
          out.textContent = ws.length ? (n ? n + ' of ' + all.length : 'No designs match') : all.length + (all.length === 1 ? ' design' : ' designs');
          /* Nothing matches: say so where the cards were, with a way back. */
          if (ws.length && !n) {
            if (!none) {
              none = h('<div class="sh-empty sh-nomatch"><b></b><div class="sh-empty-act"><button type="button" class="btn btn-ghost btn-sm">Clear</button></div></div>');
              none.querySelector('button').onclick = clear;
            }
            none.querySelector('b').textContent = 'No designs match “' + input.value.trim() + '”';
            if (!none.isConnected) g.parentNode.insertBefore(none, g.nextSibling);
          } else if (none && none.isConnected) none.remove();
        };
        find.hidden = false;
        input.disabled = false;
        input.addEventListener('input', count);
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; count(); }
          else if (e.key === 'Enter') { var first = g.querySelector('.sh-design:not([hidden]) .sh-card-art'); if (first) { e.preventDefault(); first.click(); } }
        });
        count();
        if (q0) input.focus();
      }, function (err) {
        if (!alive() || ST.view !== 'designs' || !body.isConnected) return;
        body.innerHTML = '';
        body.appendChild(errorBox(err));
      });
    } else if (view === 'makers') {
      body.innerHTML = '<div class="sh-grid sh-makers-grid mk-row-cards"><span class="skel skel-cards"></span></div>';
      need('makers').then(function () { return window.LEStudioMakers.cards(c, body.querySelector('.sh-makers-grid'), 0); }, function () { body.innerHTML = '<p class="sx-note">Quick makers did not download. Check your connection and try again.</p>'; });
    } else {
      body.innerHTML = '<div class="sh-chips" role="group" aria-label="Template groups"></div><div class="sh-grid sh-tpl-grid" aria-busy="true"><span class="skel skel-cards"></span></div>';
      need('templates').then(function () { return LE.templates.index(); }).then(function (ix) {
        ST.tplIx = ix;
        if (!alive() || ST.view !== 'templates') return;
        var wrap = { querySelector: function (s) { return body.querySelector(s === '.sh-row' ? '.sh-tpl-grid' : s); } };
        body.querySelector('.sh-tpl-grid').removeAttribute('aria-busy');
        fillTemplates(c, wrap, 0);
      }, function () { body.innerHTML = '<p class="sx-note">Templates did not download. Check your connection and try again.</p>'; });
    }
  }

  LE.home = {
    render: render, startSize: startSize, customSize: customSize, sizeSheet: sizeSheet,
    search: function (q) { return runSearch(ST.c || window.LEStudio, q).map(function (x) { return { type: x.type, title: x.t, sub: x.sub, run: x.run }; }); },
    key: KEY
  };
  /* /studio/?new=social | custom | 1200x628: the home page's starts. Read once, then dropped from the address. */
  var linkDone = false;
  function fromLink(c) {
    if (linkDone) return;
    linkDone = true;
    var v;
    try { var u = new URL(location.href); v = u.searchParams.get('new'); if (v == null) return; u.searchParams.delete('new'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { return; }
    var m = String(v).toLowerCase().match(/^(\d{2,5})x(\d{2,5})$/);
    if (v === 'social') setTimeout(function () { sizeSheet(c); }, 0);
    else if (v === 'custom') setTimeout(function () { customSize(c); }, 0);
    else if (m) setTimeout(function () { startSize(c, { w: c.clamp(+m[1], 16, 16000), h: c.clamp(+m[2], 16, 16000), name: 'Custom design' }); }, 0);
  }
  P._start = function (c, host) { render(c, host); fromLink(c); };
  /* Another file may have wrapped P._start since (the makers row does); the one assignment above is the real start. */
  /* A new design started somewhere else (a template, a photo) clears #sx-start; the object URLs go with it. */
  d.addEventListener('visibilitychange', function () { if (ST.host && ST.host.hidden) release(); });
})();
