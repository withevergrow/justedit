/* JustEdit studio panels. Each panel renders into the side panel or phone sheet. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = {};
  var LE = window.LE;

  function tabs(c, body, list, active, onPick) {
    var bar = c.h('<div class="sx-tabs-row" role="tablist"></div>');
    list.forEach(function (t) {
      var b = c.h('<button type="button" role="tab" aria-selected="' + (t[0] === active) + '">' + c.esc(t[1]) + '</button>');
      b.onclick = function () { onPick(t[0]); };
      bar.appendChild(b);
    });
    body.appendChild(bar);
    return bar;
  }
  /* A panel search field: the kit's (LE.pk.search: clear button, Esc, "/" to focus), still the .sx-search box older modules expect. */
  function searchBox(c, body, placeholder, value, onInput) {
    if (LE.pk) {
      var s = LE.pk.search(body, { placeholder: placeholder, value: value || '', debounce: 160, onInput: onInput });
      return s.input;
    }
    var wrap = c.h('<div class="sx-search">' + c.ic('search') + '<input type="search" placeholder="' + c.esc(placeholder) + '" aria-label="' + c.esc(placeholder) + '" value="' + c.esc(value || '') + '"></div>');
    var input = wrap.querySelector('input');
    input.addEventListener('input', c.debounce(function () { onInput(input.value.trim()); }, 160));
    body.appendChild(wrap);
    return input;
  }
  function grid(cls) { var g = document.createElement('div'); g.className = 'sx-grid ' + (cls || ''); return g; }
  function btn(c, label, icon, cls, fn) {
    var b = c.h('<button type="button" class="' + (cls || 'btn btn-ghost btn-sm') + '">' + (icon ? c.ic(icon) : '') + '<span>' + c.esc(label) + '</span></button>');
    if (fn) b.onclick = fn;
    return b;
  }
  function note(c, text, cls) { return c.h('<p class="sx-note' + (cls ? ' ' + cls : '') + '">' + c.esc(text) + '</p>'); }
  /* A fold (contract 2): what most people use stays in view, the rest waits behind a title. Same shape as c.ui.section
     (its .sx-sec-body takes the content). Open when remembered open (le-panelux.js), when o.open, or when o.active (in use). */
  function fold(c, title, id, o) {
    o = o || {};
    var open = !!o.open;
    try { var s = JSON.parse(localStorage.getItem('le-folds') || '{}'); if (s && s.hasOwnProperty(id)) open = !!s[id]; } catch (e) {}
    return c.h('<details class="le-fold sx-sec" data-le-fold="' + c.esc(id) + '"' + (o.active || open ? ' open' : '') + (o.active ? ' data-le-active="1"' : '') + '><summary' + (o.help ? ' data-le-help="' + c.esc(o.help) + '"' : '') + '><span class="le-fold-t">' + c.esc(title) + '</span></summary><div class="sx-sec-body"></div></details>');
  }
  P._fold = fold;
  function needProject(c, body) {
    if (c.S.project) return false;
    body.appendChild(c.ui.empty('Start with a photo or a blank page', 'Open a photo from this device, try the sample, or pick a size in Design.', [
      { label: 'Open photo', gold: true, fn: function () { c.pickFiles('add'); } },
      { label: 'Try sample', fn: function () { c.useSample(); } }
    ]));
    return true;
  }
  /* Object-URL memo caches with a size limit: the least recently used URL is revoked when the cache is full, and every cache
     is emptied when a design closes (P._releaseUrls). Shared with the colour and icon modules. */
  var URL_CACHES = P._urlCaches = {};
  P._urlCache = function (name, max) {
    if (URL_CACHES[name]) return URL_CACHES[name];
    var m = new Map();
    function drop(u) { try { URL.revokeObjectURL(u); } catch (e) {} }
    var c = URL_CACHES[name] = {
      get: function (k) { if (!m.has(k)) return undefined; var v = m.get(k); m.delete(k); m.set(k, v); return v; },
      set: function (k, v) {
        if (m.has(k) && m.get(k) !== v) drop(m.get(k));
        m.delete(k); m.set(k, v);
        while (m.size > (max || 200)) { var f = m.keys().next().value; drop(m.get(f)); m.delete(f); }
        return v;
      },
      clear: function () { m.forEach(drop); m.clear(); },
      size: function () { return m.size; },
      max: max || 200
    };
    return c;
  };
  P._releaseUrls = function () { Object.keys(URL_CACHES).forEach(function (k) { URL_CACHES[k].clear(); }); };
  var svgUrls = P._urlCache('svg', 400);
  function svgUrl(id, color) {
    var key = id + '|' + (color || '');
    var hit = svgUrls.get(key);
    if (hit) return hit;
    var markup = LE.assets.svg(id, color ? { color: color } : {});
    return svgUrls.set(key, URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' })));
  }
  function draggable(node, data) {
    node.draggable = true;
    node.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData(data.asset ? 'text/x-le-asset' : 'text/x-le-el', data.asset || JSON.stringify(data));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }
  function k(c) { return c.doc ? Math.min(c.doc().width, c.doc().height) / 1080 : 1; }
  function sizeArt(w, h, bw, bh) {
    var s = Math.min(bw / w, bh / h);
    return '<span class="sx-size-art"><i style="width:' + Math.max(4, Math.round(w * s)) + 'px;height:' + Math.max(4, Math.round(h * s)) + 'px"></i></span>';
  }
  function when(ts) {
    var d = new Date(ts);
    var diff = (Date.now() - ts) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.round(diff / 60) + ' min ago';
    if (diff < 86400) return Math.round(diff / 3600) + ' h ago';
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  /* ---------- Text presets ---------- */
  var TEXT = {
    heading: { text: 'Add a heading', size: 96, weight: 800, font: 'Plus Jakarta Sans', name: 'Heading' },
    subheading: { text: 'Add a subheading', size: 56, weight: 600, font: 'Plus Jakarta Sans', name: 'Subheading' },
    body: { text: 'Add a little bit of body text', size: 34, weight: 400, font: 'Plus Jakarta Sans', name: 'Body text', lineHeight: 1.4 }
  };
  var COMBOS = [
    { id: 'serif-accent', name: 'Editorial accent', preview: '<em style="font-family:Instrument Serif;font-size:30px">Summer</em><b style="font:700 11px Plus Jakarta Sans;letter-spacing:.3em">COLLECTION</b>', layers: [
      { text: 'Summer', font: 'Instrument Serif', italic: true, weight: 400, size: 170, w: 820, dy: -40, color: '#17131F' },
      { text: 'COLLECTION 2026', font: 'Plus Jakarta Sans', weight: 700, size: 30, letterSpacing: 12, w: 820, dy: 80, color: '#17131F' }] },
    { id: 'bold-display', name: 'Bold display', preview: '<b style="font-family:Anton;font-size:30px;letter-spacing:.02em">BIG NEWS</b>', layers: [
      { text: 'BIG NEWS', font: 'Anton', weight: 400, size: 190, w: 900, color: '#17131F' }] },
    { id: 'script-sans', name: 'Script + sans', preview: '<em style="font-family:Great Vibes;font-size:32px;color:#B9832F">Thank you</em><b style="font:600 10px Montserrat;letter-spacing:.35em">FOR COMING</b>', layers: [
      { text: 'Thank you', font: 'Great Vibes', weight: 400, size: 160, w: 860, dy: -40, color: '#B9832F' },
      { text: 'FOR CELEBRATING WITH US', font: 'Montserrat', weight: 600, size: 26, letterSpacing: 10, w: 860, dy: 80, color: '#17131F' }] },
    { id: 'outlined', name: 'Outlined', preview: '<b style="font-family:Bebas Neue;font-size:34px;color:transparent;-webkit-text-stroke:1.4px #7457F0">OUTLINE</b>', layers: [
      { text: 'OUTLINE', font: 'Bebas Neue', weight: 400, size: 200, w: 900, color: 'rgba(0,0,0,0)', stroke: { width: 4, color: '#7457F0' } }] },
    { id: 'neon', name: 'Neon glow', preview: '<b style="font-family:Righteous;font-size:28px;color:#fff;text-shadow:0 0 8px #E0668E,0 0 16px #E0668E">neon nights</b>', dark: true, layers: [
      { text: 'neon nights', font: 'Righteous', weight: 400, size: 130, w: 900, color: '#FFFFFF', shadow: { color: 'rgba(224,102,142,1)', blur: 30, x: 0, y: 0 } }] },
    { id: 'retro', name: 'Retro shadow', preview: '<b style="font-family:Bungee;font-size:24px;color:#E2B15A;text-shadow:3px 3px 0 #17131F">RETRO</b>', layers: [
      { text: 'RETRO', font: 'Bungee', weight: 400, size: 150, w: 900, color: '#E2B15A', shadow: { color: 'rgba(23,19,31,1)', blur: 0, x: 10, y: 10 } }] },
    /* Set-2 originals (tools/typefoundry/build_set2.py): a thick outline with a hard offset shadow, as two layers so the
       shadow sits behind the whole outlined word. */
    { id: 'puffy', name: 'Puffy sticker', help: 'fonts-set2.puffy', preview: '<b style="font-family:Pudgewell;font-weight:900;font-size:28px;color:#FF5A3C;-webkit-text-stroke:5px #fff;paint-order:stroke fill;text-shadow:3px 3px 0 #2A1640">YUMMY!</b>', layers: [
      { text: 'YUMMY!', font: 'Pudgewell', weight: 900, size: 190, w: 920, dx: 12, dy: 14, color: '#2A1640', stroke: { width: 40, color: '#2A1640' }, name: 'Puffy sticker shadow' },
      { text: 'YUMMY!', font: 'Pudgewell', weight: 900, size: 190, w: 920, color: '#FF5A3C', stroke: { width: 40, color: '#FFFFFF' } }] },
    { id: 'chrome-bubble', name: 'Chrome bubble', help: 'fonts-set2.chrome', preview: '<b style="font-family:Pudgewell;font-weight:900;font-size:28px;background:linear-gradient(180deg,#fff,#9AA3B5 48%,#F4F6FA 52%,#5E6678);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:1px #2B3040">Shine</b>', layers: [
      { text: 'Shine', font: 'Pudgewell', weight: 900, size: 200, w: 900, dx: 8, dy: 12, color: '#1B1F2A', stroke: { width: 22, color: '#1B1F2A' }, name: 'Chrome bubble shadow' },
      { text: 'Shine', font: 'Pudgewell', weight: 900, size: 200, w: 900, color: '#C9CFDA', stroke: { width: 10, color: '#2B3040' }, fill: { type: 'linear', colors: ['#FFFFFF', '#9AA3B5', '#F4F6FA', '#5E6678'], angle: 90 } }] },
    { id: 'label', name: 'Highlighted label', preview: '<b style="font:800 14px Plus Jakarta Sans;background:#F2D594;padding:4px 10px;border-radius:999px">NEW ARRIVAL</b>', layers: [
      { text: 'NEW ARRIVAL', font: 'Plus Jakarta Sans', weight: 800, size: 44, letterSpacing: 6, w: 520, color: '#2C220F', background: { color: '#F2D594', radius: 999, padding: 22 } }] },
    { id: 'curved', name: 'Curved badge', preview: '<b style="font:700 12px Space Grotesk;letter-spacing:.3em;border-top:2px solid currentColor;border-radius:50% 50% 0 0;padding-top:4px">• CURVED •</b>', layers: [
      { text: 'MADE WITH LOVE • SINCE 2026 •', font: 'Space Grotesk', weight: 700, size: 40, letterSpacing: 8, w: 640, curve: 260, color: '#17131F' }] },
    { id: 'gradient', name: 'Gradient headline', preview: '<b style="font-family:Syne;font-size:28px;background:linear-gradient(90deg,#7457F0,#E0668E,#F2CF86);-webkit-background-clip:text;background-clip:text;color:transparent">Aurora</b>', layers: [
      { text: 'Aurora', font: 'Syne', weight: 700, size: 180, w: 900, color: '#7457F0', fill: { type: 'linear', colors: ['#7457F0', '#E0668E', '#F2CF86'], angle: 0 } }] },
    { id: 'minimal', name: 'Minimal editorial', preview: '<em style="font-family:Cormorant Garamond;font-size:26px">the quiet edit</em><span style="font:500 10px DM Sans;letter-spacing:.2em">ISSUE 04</span>', layers: [
      { text: 'the quiet edit', font: 'Cormorant Garamond', italic: true, weight: 400, size: 120, w: 900, dy: -30, color: '#17131F' },
      { text: 'ISSUE 04 — AUTUMN', font: 'DM Sans', weight: 500, size: 26, letterSpacing: 8, w: 900, dy: 70, color: '#6B6577' }] },
    { id: 'note', name: 'Handwritten note', preview: '<span style="font-family:Caveat;font-size:28px;transform:rotate(-4deg);display:inline-block">don\'t forget!</span>', layers: [
      { text: "don't forget!", font: 'Caveat', weight: 700, size: 120, w: 760, rotation: -4, color: '#D07A45' }] },
    { id: 'quote', name: 'Quote', preview: '<em style="font-family:Playfair Display;font-size:18px">“Make it simple.”</em><span style="font:500 10px Inter">— Someone wise</span>', layers: [
      { text: '“Make it simple, but significant.”', font: 'Playfair Display', italic: true, weight: 400, size: 72, w: 860, dy: -30, color: '#17131F', lineHeight: 1.25 },
      { text: '— DON DRAPER', font: 'Inter', weight: 600, size: 26, letterSpacing: 6, w: 860, dy: 110, color: '#6B6577' }] },
    { id: 'tag', name: 'Dark tag', preview: '<b style="font:700 13px Space Grotesk;background:#17131F;color:#F2D594;padding:5px 12px;border-radius:8px">LIMITED · 30% OFF</b>', layers: [
      { text: 'LIMITED · 30% OFF', font: 'Space Grotesk', weight: 700, size: 46, letterSpacing: 4, w: 620, color: '#F2D594', background: { color: '#17131F', radius: 16, padding: 24 } }] }
  ];
  function addCombo(c, combo, at) {
    var list = combo.layers.map(function (l) { return Object.assign({ type: 'text', align: 'center', name: combo.name }, l, l.color === '#17131F' && !l.background ? { autoColor: true } : null); });
    c.addLayers(list, { group: list.length > 1, name: combo.name, at: at });
  }
  P._textPreset = function (c, id, at) {
    if (TEXT[id]) { c.addText(Object.assign({}, TEXT[id]), at); return; }
    COMBOS.forEach(function (cb) { if (cb.id === id) addCombo(c, cb, at); });
  };
  P._cmd = function (c, name) {
    if (name === 'editText') { var o = c.one(); if (o) c.startTextEdit(o.id); c.closePop(); }
  };

  /* ---------- Start screen ---------- */
  P._start = function (c, host) {
    host.innerHTML =
      '<div class="sx-start-inner">' +
      '<div class="sx-hero"><span class="sx-eyebrow">' + c.ic('shield') + 'Private studio · works offline</span>' +
      '<h1>Design something <em>beautiful.</em></h1>' +
      '<p>Photos, text, stickers and every social size, made on your device. Nothing is uploaded.</p>' +
      '<div class="sx-hero-act"><button type="button" class="btn btn-gold btn-lg" data-s="open">' + c.ic('image') + '<span>Open a photo</span></button>' +
      '<button type="button" class="btn btn-ghost btn-lg" data-s="sample">' + c.ic('sparkle') + '<span>Try the sample</span></button></div>' +
      '<div class="sx-start-quick"><span>Or make a post from a photo</span><div class="sx-quick-row">' +
      [['ig-post', 'Square post'], ['ig-portrait', 'Portrait post'], ['ig-story', 'Story']].map(function (q) { return '<button type="button" class="sx-quick-chip" data-q="' + q[0] + '">' + c.esc(q[1]) + '</button>'; }).join('') + '</div></div>' +
      '<small class="sx-hero-drop">' + (c.coarse && c.coarse() ? '' : 'Or drop photos anywhere · paste with Ctrl V · ') + '<button type="button" class="sx-link" data-s="import">' + c.ic('file') + 'Open a saved file</button></small></div>' +
      '<div class="sx-start-sec"><h2>Start with a size</h2><div class="sx-size-row"></div></div>' +
      '<div class="sx-start-sec sx-start-recent" hidden><div class="sx-sec-head"><h2>Your designs</h2><button type="button" class="sx-link" data-s="all">See all</button></div><div class="sx-proj-row"></div></div>' +
      '</div>';
    host.querySelector('[data-s="open"]').onclick = function () { c.pickFiles('add'); };
    host.querySelector('[data-s="sample"]').onclick = function () { c.useSample(); };
    host.querySelector('[data-s="import"]').onclick = function () { c.pickFiles('project'); };
    host.querySelector('[data-s="all"]').onclick = function () { c.openPanel('projects'); };
    [].forEach.call(host.querySelectorAll('[data-q]'), function (b) {
      var s0 = c.SIZES.filter(function (x) { return x.id === b.getAttribute('data-q'); })[0];
      b.onclick = function () { if (c.photoTo) c.photoTo(s0.w, s0.h, s0.name); else c.pickFiles('add'); };
    });
    var row = host.querySelector('.sx-size-row');
    ['ig-post', 'ig-portrait', 'ig-story', 'yt-thumb', 'wa-status', 'gbp-post', 'fb-cover', 'li-banner', 'pin', 'a4'].forEach(function (id) {
      var s = c.SIZES.filter(function (x) { return x.id === id; })[0];
      if (!s) return;
      var b = c.h('<button type="button" class="sx-size-card">' + sizeArt(s.w, s.h, 92, 60) + '<b>' + c.esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + '</small></button>');
      b.onclick = function () { c.newDesign(s.w, s.h, s.name); };
      row.appendChild(b);
    });
    var custom = c.h('<button type="button" class="sx-size-card"><span class="sx-size-art">' + c.ic('plus') + '</span><b>Custom size</b><small>Any width × height</small></button>');
    custom.onclick = function () { customSizeModal(c, function (w, h) { c.newDesign(w, h, 'Custom design'); }); };
    row.appendChild(custom);
    LE.project.list().then(function (list) {
      if (!list.length) return;
      if (c.coach) c.coach('off');
      var sec = host.querySelector('.sx-start-recent');
      if (!sec) return;
      sec.hidden = false;
      var pr = sec.querySelector('.sx-proj-row');
      pr.setAttribute('role', 'list');
      pr.setAttribute('aria-label', 'Recent designs');
      list.slice(0, 8).forEach(function (p) { pr.appendChild(projectCard(c, p, true)); });
    }, function () {});
  };
  function customSizeModal(c, done, w0, h0) {
    var body = c.h('<form class="sx-form"><div class="sx-wh"><label>Width<input class="sx-input" type="number" min="16" max="16000" value="' + (w0 || 1080) + '" required></label><span>×</span><label>Height<input class="sx-input" type="number" min="16" max="16000" value="' + (h0 || 1080) + '" required></label></div><p class="sx-note">Pixels. Up to 16 000 on a side.</p><button type="submit" class="btn btn-gold">Create</button></form>');
    body.onsubmit = function (e) {
      e.preventDefault();
      var ins = body.querySelectorAll('input');
      var w = c.clamp(Math.round(Number(ins[0].value) || 0), 16, 16000), h = c.clamp(Math.round(Number(ins[1].value) || 0), 16, 16000);
      c.closeModal();
      done(w, h);
    };
    c.openModal('Custom <em>size</em>', body);
  }
  var descSeq = 0;
  function projectCard(c, p, compact) {
    var did = 'sx-pd-' + (++descSeq);
    var card = c.h('<div class="sx-proj' + (compact ? ' is-compact' : '') + '" role="listitem" data-id="' + c.esc(p.id) + '"><button type="button" class="sx-proj-art" aria-label="Open ' + c.esc(p.name) + '" aria-describedby="' + did + '"><span class="sx-proj-ph">' + c.ic('design') + '</span></button><div class="sx-proj-meta"><b title="' + c.esc(p.name) + '">' + c.esc(p.name) + '</b><small id="' + did + '">' + (p.width ? p.width + ' × ' + p.height + ' · ' : '') + when(p.updatedAt) + (p.pages > 1 ? ' · ' + p.pages + ' pages' : '') + '</small></div>' + (compact ? '' : '<button type="button" class="sx-iconbtn sx-proj-more" aria-label="More for ' + c.esc(p.name) + '" title="More">' + c.ic('more') + '</button>') + '</div>');
    /* A short row (the start screen's recent designs) has its few pictures loaded at once. */
    if (p.thumb) lazyThumb(card.querySelector('.sx-proj-art'), p.thumb, { revoke: true, eager: compact });
    if (c.S.project && c.S.project.id === p.id) card.classList.add('is-current');
    card.__name = String(p.name || '').toLowerCase();
    card.querySelector('.sx-proj-art').onclick = function () {
      if (c.S.project && c.S.project.id === p.id) return;
      opening(card, function () { return c.openProject(p.id); }, { name: p.name, fail: function (err) { if (err && err.gone) dropProject(c, card); } });
    };
    var more = card.querySelector('.sx-proj-more');
    if (more) more.onclick = function () { projectMenu(c, p, more, card); };
    return card;
  }
  /* A card leaves the Your designs list (deleted here or in another tab): the list counts again, the focus moves to the
     next card (or the one before, or the find field) so a keyboard user keeps their place; an emptied list is drawn again. */
  function dropProject(c, card, focus) {
    var grid = card && card.parentNode;
    if (!grid) { c.renderPanel(true); return; }
    var next = card.nextElementSibling, prev = card.previousElementSibling;
    while (next && (next.hidden || !next.classList.contains('sx-proj'))) next = next.nextElementSibling;
    while (prev && (prev.hidden || !prev.classList.contains('sx-proj'))) prev = prev.previousElementSibling;
    card.remove();
    if (!grid.querySelector('.sx-proj')) { c.renderPanel(true); return; }
    if (grid.__recount) grid.__recount();
    if (focus) {
      var to = (next || prev) ? (next || prev).querySelector('.sx-proj-art') : grid.__find;
      if (to) to.focus();
    }
  }
  /* Design thumbnails in lists: a picture is decoded only when its card comes within about a screen of the part of the
     list that shows. Each scrolling list has its own observer, rooted at the element that scrolls it (an observer on the
     window would see only what the window clips, so its margin would do nothing inside a panel or the home). o.eager
     loads at once (a short row that scrolls sideways). The object URL is made then, and revoked once the picture has
     loaded (o.revoke) or by the list's owner through o.track(url) when it redraws. */
  var thumbIOs = typeof WeakMap === 'function' ? new WeakMap() : null, winIO = null, thumbQ = [];
  function makeIO(root) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); showThumb(e.target); } });
    }, { root: root, rootMargin: root ? '100% 25%' : '600px 200px' });
    io.__hosts = [];
    return io;
  }
  function scrollRoot(el) {
    for (var n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      var oy = getComputedStyle(n).overflowY;
      if (oy === 'auto' || oy === 'scroll') return n;
    }
    return null;
  }
  function observerFor(host) {
    var box = host.parentElement && host.parentElement.parentElement;   /* the list: every card in it shares one root */
    var root = box && box.__thumbRoot !== undefined ? box.__thumbRoot : scrollRoot(host);
    if (box) box.__thumbRoot = root;
    if (!root || !thumbIOs) return winIO || (winIO = makeIO(null));
    var io = thumbIOs.get(root);
    if (!io) { io = makeIO(root); thumbIOs.set(root, io); }
    return io;
  }
  function flushThumbs() {
    var q = thumbQ, seen = [];
    thumbQ = [];
    q.forEach(function (host) {
      if (!host.__leThumb) return;
      if (!host.isConnected) { if ((host.__leTries = (host.__leTries || 0) + 1) < 4) thumbQ.push(host); return; }
      var io = observerFor(host);
      if (seen.indexOf(io) < 0) {
        seen.push(io);
        /* Cards a redraw threw away are no longer watched. */
        io.__hosts = io.__hosts.filter(function (x) { if (x.isConnected && x.__leThumb) return true; io.unobserve(x); return false; });
      }
      io.__hosts.push(host);
      io.observe(host);
    });
    if (thumbQ.length) requestAnimationFrame(flushThumbs);
  }
  function showThumb(host) {
    var t = host.__leThumb;
    if (!t) return;
    host.__leThumb = null;
    var url = URL.createObjectURL(t.blob);
    if (t.o.track) t.o.track(url);
    var img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.onload = function () { if (t.o.revoke) URL.revokeObjectURL(url); host.classList.add('has-img'); if (t.o.done) t.o.done(img); };
    img.onerror = function () { if (t.o.revoke) URL.revokeObjectURL(url); img.remove(); };
    img.src = url;
    host.appendChild(img);
  }
  function lazyThumb(host, blob, o) {
    if (!host || !blob) return;
    host.__leThumb = { blob: blob, o: o || {} };
    if ((o && o.eager) || !('IntersectionObserver' in window)) { showThumb(host); return; }
    /* Cards are put in the page right after they are made: their list (and what scrolls it) is known a frame later. */
    thumbQ.push(host);
    if (thumbQ.length === 1) requestAnimationFrame(flushThumbs);
  }
  /* Something said to screen readers (a hidden polite live region of its own). */
  function say(text) {
    var n = document.getElementById('le-designs-live');
    if (!n) {
      n = document.createElement('div');
      n.id = 'le-designs-live';
      n.setAttribute('role', 'status');
      n.setAttribute('aria-live', 'polite');
      n.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';
      document.body.appendChild(n);
    }
    n.textContent = '';
    setTimeout(function () { n.textContent = text; }, 30);
  }
  /* Opening a design (or a version) from a card: the card answers at once (is-opening), and if it takes longer than
     150 ms a progress bar shows on it (is-slow) and "Opening <name>…" is said. A second tap while it opens does nothing.
     o.fail(err) runs if it could not be opened (err.gone: it was deleted, in another tab say). */
  function opening(card, run, o) {
    o = o || {};
    if (!card || card.classList.contains('is-opening')) return Promise.resolve();
    card.classList.add('is-opening');
    card.setAttribute('aria-busy', 'true');
    var t = setTimeout(function () { card.classList.add('is-slow'); if (o.name) say('Opening ' + o.name + '…'); }, 150);
    var end = function () { clearTimeout(t); card.classList.remove('is-opening', 'is-slow'); card.removeAttribute('aria-busy'); };
    return Promise.resolve().then(run).then(function (x) { end(); return x; }, function (err) { end(); if (o.fail) o.fail(err); });
  }
  P._lazyThumb = lazyThumb;
  P._opening = opening;
  P._say = say;
  P._dropProject = dropProject;
  function projectMenu(c, p, anchor, card) {
    var inList = function () { return card && card.isConnected && card.parentNode && card.parentNode.classList.contains('sx-proj-grid'); };
    var m = c.h('<div class="sx-menu"><button type="button" data-a="open">' + c.ic('projects') + 'Open</button><button type="button" data-a="rename">' + c.ic('text') + 'Rename</button><button type="button" data-a="dup">' + c.ic('copy') + 'Duplicate</button><button type="button" data-a="export">' + c.ic('file') + 'Download design pack</button><hr><button type="button" data-a="del" class="is-danger">' + c.ic('trash') + 'Delete</button></div>');
    m.onclick = function (e) {
      var b = e.target.closest('[data-a]');
      if (!b) return;
      var a = b.getAttribute('data-a');
      c.closePop();
      if (a === 'open') { if (card) card.querySelector('.sx-proj-art').click(); else c.openProject(p.id); }
      else if (a === 'rename') {
        var form = c.h('<form class="sx-form"><label>Name<input class="sx-input" maxlength="120" value="' + c.esc(p.name) + '"></label><button type="submit" class="btn btn-gold">Rename</button></form>');
        form.onsubmit = function (e2) {
          e2.preventDefault();
          var v = form.querySelector('input').value.trim() || p.name;
          c.closeModal();
          LE.project.rename(p.id, v).then(function (nm) {
            nm = nm || v;
            if (c.S.project && c.S.project.id === p.id) { c.S.project.name = nm; var n = document.getElementById('sx-name'); if (n) n.value = nm; }
            if (!inList()) { c.renderPanel(true); return; }
            /* Renamed where it is: the find text, the scroll and the focus stay. */
            p.name = nm; card.__name = nm.toLowerCase();
            var b = card.querySelector('.sx-proj-meta b'); b.textContent = nm; b.title = nm;
            card.querySelector('.sx-proj-art').setAttribute('aria-label', 'Open ' + nm);
            anchor.setAttribute('aria-label', 'More for ' + nm);
            if (card.parentNode.__recount) card.parentNode.__recount();
            /* The dialog's opener (a menu item) is gone: the focus goes back to this card's menu button. */
            if (!document.activeElement || document.activeElement === document.body) anchor.focus();
          }, function (err) { c.toast((err && err.message) || 'That design could not be renamed.'); });
        };
        c.openModal('Rename <em>design</em>', form);
      } else if (a === 'dup') {
        LE.project.duplicate(p.id).then(function (doc) { return LE.project.card ? LE.project.card(doc.id) : null; }).then(function (cp) {
          c.toast('Duplicated');
          if (!cp || !inList()) { c.renderPanel(true); return; }
          /* The copy goes in next to the design it came from. */
          card.parentNode.insertBefore(projectCard(c, cp), card);
          if (card.parentNode.__recount) card.parentNode.__recount();
        }, function (err) { c.toast((err && err.message) || 'That design could not be duplicated.'); });
      }
      else if (a === 'export') {
        c.exportProject({ id: p.id, thumb: p.thumb });
      } else if (a === 'del') {
        var body = c.h('<div class="sx-form"><p>Delete “' + c.esc(p.name) + '” and its version history from this device? Photos used by other designs are kept.</p><div class="sx-row-end"><button type="button" class="btn btn-ghost" data-n>Cancel</button><button type="button" class="btn btn-danger" data-y>Delete</button></div></div>');
        body.querySelector('[data-n]').onclick = c.closeModal;
        body.querySelector('[data-y]').onclick = function () {
          c.closeModal();
          var current = c.S.project && c.S.project.id === p.id;
          LE.project.remove(p.id).then(function () {
            c.toast('Deleted');
            if (current) { try { localStorage.removeItem('le-studio-last'); } catch (err) {} c.cmd('newDesign'); }
            else if (inList()) dropProject(c, card, true);
            else c.renderPanel(true);
          });
        };
        c.openModal('Delete <em>design?</em>', body);
      }
    };
    c.openPop(anchor, m, { cls: 'sx-pop-menu' });
  }

  /* ---------- Design: templates + sizes ---------- */
  P.design = {
    title: 'Templates', eyebrow: 'Templates & sizes',
    render: function (c, body, o) {
      var tab = o.tab || 'gallery';   /* the template gallery first (le-studio-templates.js); "templates" are the layouts and collages */
      var pk = LE.pk, st = null;
      function go(t) { c.size.cancel(); c.openPanel('design', { tab: t }); }
      if (pk && tab === 'history') {
        /* Earlier sizes live inside Resize: a page with a Back arrow to it. */
        pk.header(body, { title: 'Earlier sizes', back: function () { go('sizes'); } });
      } else if (pk) {
        st = pk.sticky(body);
        pk.seg(st, [{ id: 'gallery', label: 'Templates' }, { id: 'templates', label: 'Layouts' }, { id: 'sizes', label: 'Resize' }], { value: tab, label: 'Design', onChange: go });
      } else tabs(c, body, [['gallery', 'Templates'], ['templates', 'Layouts'], ['sizes', 'Resize'], ['history', 'Earlier sizes']], tab, go);
      if (tab === 'gallery') return P._gallery(c, body, o, st);
      if (tab === 'templates') return P._templates(c, body);   /* le-studio-panels-more.js, as are Resize and Size history */
      if (tab === 'history') return P._sizeHistory(c, body);
      P._sizes(c, body);
      if (pk) {
        var more = c.h('<button type="button" class="pk-link sx-earlier">Earlier sizes</button>');
        more.onclick = function () { go('history'); };
        body.appendChild(more);
      }
    },
    close: function (c) { if (c.S.preview && c.S.preview.type === 'size') c.size.cancel(); }
  };

  /* ---------- Elements ---------- */
  var ICON_TOPICS = [['star', 'Popular'], ['arrow', 'Arrows'], ['heart', 'Love'], ['sun', 'Weather'], ['camera', 'Photo'], ['shopping', 'Shop'], ['message', 'Social'], ['coffee', 'Food'], ['plane', 'Travel'], ['chart', 'Business'], ['leaf', 'Nature'], ['music', 'Music']];
  var EMOJI_TOPICS = [['smiling face', 'Smileys'], ['heart', 'Hearts'], ['hand', 'Hands'], ['party', 'Party'], ['flower', 'Nature'], ['food', 'Food'], ['cat', 'Animals'], ['car', 'Travel'], ['star', 'Symbols'], ['fire', 'Hot']];
  var STICKERS = ['sale-ribbon', 'corner-ribbon', 'starburst', 'badge-new', 'stamp-approved', 'stamp-draft', 'stamp-confidential', 'stamp-paid', 'speech-round', 'speech-square', 'speech-thought', 'tape-strip', 'tape-diagonal', 'sparkles', 'sparkle', 'arrow-scribble', 'arrow-curved-hand', 'underline-scribble', 'circle-scribble', 'heart', 'heart-outline', 'crown', 'seal', 'price-tag', 'frame', 'frame-corners', 'blob', 'blob-rose', 'wave', 'wave-double', 'burst-rays', 'star', 'check-seal', 'banner-flag', 'label-pill', 'confetti', 'swoosh', 'highlighter', 'flourish', 'medal', 'bookmark', 'washi'];
  /* Photo frames: [shape id, name, group, search words]. A frame is a shape from the catalogue (le-assets.js) used as a
     clip on a photo (layer.mask), so the ids are kept in saved designs: add and reorder freely, never rename an id. */
  var FRAME_GROUPS = [['basic', 'Basic shapes'], ['puzzle', 'Puzzles'], ['tiles', 'Tiles and strips'], ['fun', 'Fun shapes']];
  var MASKS = [['none', 'None'],
    ['ellipse', 'Circle', 'basic', 'round oval portrait profile'], ['rounded-rectangle', 'Rounded', 'basic', 'soft corners card square rectangle'], ['squircle', 'Soft square', 'basic', 'squircle app icon rounded'],
    ['pill', 'Pill', 'basic', 'capsule long rounded'], ['arch', 'Arch', 'basic', 'window door doorway wedding'], ['half-circle', 'Dome', 'basic', 'half circle semicircle sunrise'],
    ['rounded-top', 'Rounded top', 'basic', 'tab tombstone window'], ['leaf-rect', 'Leaf corners', 'basic', 'leaf petal modern'], ['chamfer', 'Cut corners', 'basic', 'bevel label'],
    ['ticket', 'Ticket', 'basic', 'coupon voucher pass'], ['diamond', 'Diamond', 'basic', 'rhombus'], ['triangle', 'Triangle', 'basic', ''], ['pentagon', 'Pentagon', 'basic', ''],
    ['hexagon', 'Hexagon', 'basic', 'honeycomb'], ['octagon', 'Octagon', 'basic', ''],
    ['puzzle-3x3-gap', 'Puzzle, one piece missing', 'puzzle', 'jigsaw pieces gap'], ['puzzle-4x4-gaps', 'Puzzle, two pieces missing', 'puzzle', 'jigsaw pieces gap'],
    ['puzzle-5x4-gaps', 'Puzzle, three pieces missing', 'puzzle', 'jigsaw pieces gap'], ['puzzle-2x2', 'Puzzle, 4 pieces', 'puzzle', 'jigsaw'], ['puzzle-3x3', 'Puzzle, 9 pieces', 'puzzle', 'jigsaw'],
    ['puzzle-piece', 'Puzzle piece', 'puzzle', 'jigsaw single'],
    ['tiles-4x4-gaps', 'Tiles, some missing', 'tiles', 'grid squares mosaic gap pixel'], ['tiles-5x5-gaps', 'Small tiles, some missing', 'tiles', 'grid squares mosaic gap pixel'],
    ['tiles-fade', 'Fading tiles', 'tiles', 'grid squares mosaic pixel dissolve scatter'], ['tiles-2x2', 'Four tiles', 'tiles', 'grid squares mosaic window panes'],
    ['tiles-3x3', 'Nine tiles', 'tiles', 'grid squares mosaic window panes'], ['tiles-round', 'Rounded tiles', 'tiles', 'grid squares mosaic soft'], ['tiles-checker', 'Checkerboard', 'tiles', 'chess checkered grid squares mosaic'],
    ['tiles-dots', 'Dots', 'tiles', 'grid circles polka halftone'], ['strips', 'Strips', 'tiles', 'stripes bars slats blinds columns panels'], ['strips-stagger', 'Stepped strips', 'tiles', 'stripes bars slats columns panels'],
    ['heart', 'Heart', 'fun', 'love valentine'], ['star', 'Star', 'fun', 'favourite'], ['star-4', 'Sparkle', 'fun', 'twinkle four point star'], ['burst', 'Burst', 'fun', 'starburst sale badge'],
    ['seal-badge', 'Scalloped', 'fun', 'seal stamp badge wavy edge'], ['flower', 'Flower', 'fun', 'petal blossom daisy'], ['cloud', 'Cloud', 'fun', 'sky dream'], ['speech-round', 'Bubble', 'fun', 'speech chat talk'],
    ['shield', 'Shield', 'fun', 'crest badge'], ['drop', 'Drop', 'fun', 'water teardrop'], ['plus', 'Plus', 'fun', 'cross medical'], ['blob', 'Blob', 'fun', 'organic'], ['blob-2', 'Blob 2', 'fun', 'organic'],
    ['blob-3', 'Blob 3', 'fun', 'organic'], ['blob-4', 'Blob 4', 'fun', 'organic']];
  /* The frames a group holds ('all' or nothing: every frame), in the order of the list. */
  function framesIn(group) { return MASKS.slice(1).filter(function (m) { return !group || group === 'all' || m[2] === group; }); }
  var FRAME_FIRST = ['ellipse', 'heart', 'puzzle-3x3-gap', 'tiles-4x4-gaps', 'arch', 'star'];
  function shapeThumb(c, sp, size) {
    var w = size, h = size;
    var open = c.isOpenShape(sp.id);
    var line = /line|arrow-line/.test(sp.id) && !/polyline/.test(sp.id);
    if (line) h = size * 0.3;
    else if (sp.aspect > 0) { if (sp.aspect >= 1) h = size / Math.min(sp.aspect, 3.2); else w = size * sp.aspect; }   /* wide or tall shapes keep their proportions */
    var d = '';
    /* Corner radii are in page pixels for a 300 px shape: scaled to the thumbnail, so a rounded rectangle stays one. */
    var tp = {};
    Object.keys(sp.editable || {}).forEach(function (key) { var e = sp.editable[key]; if (e && typeof e.default === 'number' && /radius|corner/i.test(key)) tp[key] = e.default * size / 300 * 2; });
    if (sp.cells) tp.gap = 2;   /* puzzles and tiles: wider seams, so the pieces read at this size */
    try { d = sp.path(w, h, tp); } catch (e) { d = ''; }
    var stroke = open || sp.id === 'ring';
    var vb = '0 0 ' + w + ' ' + h;
    return '<svg viewBox="' + vb + '" width="100%" height="100%" aria-hidden="true" style="overflow:visible"><path d="' + c.esc(d) + '" fill="' + (stroke && sp.id !== 'ring' ? 'none' : 'currentColor') + '" fill-rule="' + (sp.fillRule || 'nonzero') + '" stroke="' + (stroke ? 'currentColor' : 'none') + '" stroke-width="' + (stroke ? 3 : 0) + '" stroke-linecap="round"' + (sp.dash ? ' stroke-dasharray="' + sp.dash.join(' ') + '"' : '') + '/></svg>';
  }
  /* The lists the Elements home and its categories (le-studio-elements.js) draw from. */
  P._elData = { ICON_TOPICS: ICON_TOPICS, EMOJI_TOPICS: EMOJI_TOPICS, STICKERS: STICKERS, MASKS: MASKS, FRAME_GROUPS: FRAME_GROUPS, framesIn: framesIn };
  P.elements = {
    title: 'Elements', eyebrow: 'Shapes, graphics, stickers', keepScroll: true,   /* shown again as it was left (le-studio.js KEEP): Elements remembers its scroll */
    render: function (c, body, o) {
      /* The home (search, recently used, recommended, categories) and every category: le-studio-elements.js, which loads
         with the panel. What follows is the plain fallback, kept for a module that did not arrive. */
      if (P._elements) return P._elements(c, body, o || {});
      var tab = o.tab || 'all';
      var q = o.q || '';
      var bar = c.h('<div class="sx-sticky"></div>');
      body.appendChild(bar);
      /* On the Icons tab the box searches the 1,000 withicons icons in the chosen style (le-studio-icons.js). */
      var PH_ALL = 'Search icons, emoji, stickers', PH_ICONS = 'Search 1,000 icons';
      var sin = searchBox(c, bar, tab === 'icons' ? PH_ICONS : PH_ALL, tab === 'icons' ? (o.wiQ || '') : q, function (v) {
        if (c.S.panelOpts.tab === 'icons' && P._withIcons) { c.S.panelOpts.wiQ = v; c.S.panelOpts.wiMode = 'browse'; if (!(P._wiQuery && P._wiQuery(c, v))) draw(); return; }
        c.S.panelOpts.q = v; c.S.panelOpts.tab = v ? 'search' : 'all'; draw();
      });
      bar.classList.toggle('is-icons', tab === 'icons');
      var tb = tabs(c, bar, [['all', 'All'], ['shapes', 'Shapes'], ['lines', 'Lines'], ['icons', 'Icons'], ['emoji', 'Emoji'], ['stickers', 'Stickers'], ['frames', 'Frames']], tab, function (t) { c.S.panelOpts.tab = t; c.S.panelOpts.q = ''; c.S.panelOpts.wiQ = ''; sin.value = ''; sin.placeholder = t === 'icons' ? PH_ICONS : PH_ALL; bar.classList.toggle('is-icons', t === 'icons'); tb.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-selected', ['all', 'shapes', 'lines', 'icons', 'emoji', 'stickers', 'frames'][i] === t); }); draw(); });
      tb.classList.add('is-scroll');
      var host = c.h('<div class="sx-el-host"></div>');
      body.appendChild(host);
      function draw() {
        host.innerHTML = '';
        var t = c.S.panelOpts.tab || 'all';
        var query = c.S.panelOpts.q || '';
        var hook = function () { if (P._elHook) P._elHook(c, host, t, query); };   /* Christmas & winter: shelf, collection, search (le-studio-xmas.js) */
        if (query) { searchAll(c, host, query); return hook(); }
        if (t === 'all') {
          /* In view: what most designs use. Stickers, emoji and frames wait in folds and load when opened. */
          recent(c, host);
          shapes(c, host, 8, 'shapes');
          lines(c, host, 4);
          iconTopic(c, host, 'star', 'Icons', 12, 'icons');
          foldSec(c, host, 'Stickers', 'el.stickers', 'stickers', function (b) { stickers(c, b, 9, 'stickers'); });
          foldSec(c, host, 'Emoji', 'el.emoji', 'emoji', function (b) { emojiTopic(c, b, 'smiling face', 'Emoji', 12, 'emoji'); });
          foldSec(c, host, 'Photo frames', 'el.frames', 'frames', function (b) { frames(c, b, 6, 'frames'); });
        } else if (t === 'shapes') shapes(c, host);
        else if (t === 'lines') lines(c, host);
        else if (t === 'icons') icons(c, host);
        else if (t === 'emoji') emojis(c, host);
        else if (t === 'stickers') stickers(c, host);
        else if (t === 'frames') frames(c, host);
        hook();
      }
      draw();
    }
  };
  var EL_HELP = { 'Recently used': 'el.recent', Shapes: 'el.shapes', 'Lines & arrows': 'el.lines', Icons: 'el.icons', Stickers: 'el.stickers', Emoji: 'el.emoji', 'Photo frames': 'el.frames' };
  function sec(c, host, title, more) {
    if (host.__foldBody) return host;
    var s = c.ui.section(title, more ? '<button type="button" class="sx-link">See all</button>' : '');
    if (more) s.querySelector('.sx-link').onclick = function () { c.openPanel('elements', { tab: more }); };
    if (EL_HELP[title]) s.setAttribute('data-le-help', EL_HELP[title]);
    host.appendChild(s);
    return s.querySelector('.sx-sec-body');
  }
  /* A section of the All tab that waits in a fold; its content is drawn the first time it opens. */
  function foldSec(c, host, title, id, more, fill) {
    var f = fold(c, title, id, { help: id });
    var b = f.querySelector('.sx-sec-body');
    var inner = c.h('<div class="sx-fold-in"></div>');
    inner.__foldBody = true;
    b.appendChild(inner);
    var all = btn(c, 'See all ' + title.toLowerCase(), 'right', 'sx-link sx-fold-all', function () { c.openPanel('elements', { tab: more }); });
    b.appendChild(all);
    host.appendChild(f);
    var done = false;
    var go = function () { if (done || !f.open) return; done = true; fill(inner); };
    f.addEventListener('toggle', go);
    go();
    return f;
  }
  function tile(c, html, label, fn, drag) {
    var b = c.h('<button type="button" class="sx-tile" aria-label="' + c.esc(label) + '" title="' + c.esc(label) + '">' + html + '</button>');
    b.onclick = fn;
    if (drag) draggable(b, drag);
    return b;
  }
  function recent(c, host) {
    var list = c.lsGet('le-studio-recent-el', []);
    if (!list.length) return;
    var g = grid('sx-grid-6');
    var body = sec(c, host, 'Recently used');
    body.appendChild(g);
    list.slice(0, 12).forEach(function (it) {
      if (it.kind === 'shape') {
        var sp = c.shapeSpec(it.id);
        if (sp) g.appendChild(tile(c, shapeThumb(c, sp, 40), sp.name, function () { c.addShape(it.id); }, it));
      } else if (it.kind === 'svg') {
        var set = it.id.split(':')[0];
        var t = tile(c, '<img alt="" data-lazy>', it.id.split(':')[1], function () { addSvgSafe(c, it.id); }, it);
        g.appendChild(t);
        LE.assets.load(set).then(function () { try { t.querySelector('img').src = svgUrl(it.id); } catch (e) { t.remove(); } }).catch(function () { t.remove(); });
      }
    });
  }
  function addSvgSafe(c, id) {
    LE.assets.load(id.split(':')[0]).then(function () { c.addSvg(id); }).catch(function () { c.toast('Graphics are not available offline yet.'); });
  }
  function shapes(c, host, limit, more) {
    var body = sec(c, host, 'Shapes', more);
    var g = grid('sx-grid-4');
    var list = c.shapeList().filter(function (s) { return !c.isOpenShape(s.id) && !/^(arrow-line)$/.test(s.id); });
    (limit ? list.slice(0, limit) : list).forEach(function (sp) {
      g.appendChild(tile(c, shapeThumb(c, sp, 48), sp.name, function () { c.addShape(sp.id); }, { kind: 'shape', id: sp.id }));
    });
    body.appendChild(g);
  }
  function lines(c, host, limit) {
    var body = sec(c, host, 'Lines & arrows', limit ? 'lines' : null);
    var g = grid('sx-grid-4');
    var list = c.shapeList().filter(function (s) { return c.isOpenShape(s.id) || /arrow/.test(s.id); });
    (limit ? list.slice(0, limit) : list).forEach(function (sp) {
      g.appendChild(tile(c, shapeThumb(c, sp, 48), sp.name, function () { c.addShape(sp.id); }, { kind: 'shape', id: sp.id }));
    });
    body.appendChild(g);
  }
  function lazyGrid(c, g, ids, kind) {
    ids.forEach(function (id) {
      var t = tile(c, '<img alt="">', id.split(':')[1].replace(/-/g, ' '), function () { c.addSvg(id); }, { kind: 'svg', id: id });
      t.setAttribute('data-lazy', id);
      t.classList.add('is-' + kind);
      g.appendChild(t);
    });
    c.ui.lazy(g, function (n) {
      try { n.querySelector('img').src = svgUrl(n.getAttribute('data-lazy')); } catch (e) { n.remove(); }
    });
  }
  function loading(c, body) { var n = c.h('<div class="sx-loading">' + c.ic('sparkle') + 'Loading graphics…</div>'); body.appendChild(n); return n; }
  function iconTopic(c, host, q, title, limit, more) {
    var body = sec(c, host, title, more);
    var ld = loading(c, body);
    var set = c.lsGet('le-studio-iconset', 'lucide');
    if (set === 'withicons') set = 'lucide';
    LE.assets.load(set).then(function () {
      ld.remove();
      var g = grid('sx-grid-6');
      lazyGrid(c, g, LE.assets.search(q, { set: set, limit: limit || 60 }).map(function (r) { return r.id; }), 'icon');
      body.appendChild(g);
    }).catch(function () { ld.textContent = 'Icons are not available offline yet.'; });
  }
  function icons(c, host) {
    if (P._withIcons) return P._withIcons(c, host);
    var styled = !!P._withIcons;
    var set = c.lsGet('le-studio-iconset', styled ? 'withicons' : 'lucide');
    if (set === 'withicons' && !styled) set = 'lucide';
    host.appendChild(c.ui.seg((styled ? [['withicons', '34 styles']] : []).concat([['lucide', 'Lucide'], ['phosphor', 'Phosphor']]), set, function (v) { c.lsSet('le-studio-iconset', v); c.renderPanel(true); }, 'sx-seg-sm sx-seg-fill'));
    if (set === 'withicons') return P._withIcons(c, host);
    var topic = c.S.panelOpts.topic || 'star';
    var chips = c.h('<div class="sx-chips is-scroll"></div>');
    ICON_TOPICS.forEach(function (t) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (t[0] === topic) + '">' + c.esc(t[1]) + '</button>');
      b.onclick = function () { c.S.panelOpts.topic = t[0]; c.renderPanel(true); };
      chips.appendChild(b);
    });
    host.appendChild(chips);
    var body = c.h('<div></div>');
    host.appendChild(body);
    var ld = loading(c, body);
    LE.assets.load(set).then(function () {
      ld.remove();
      var g = grid('sx-grid-6');
      lazyGrid(c, g, LE.assets.search(topic, { set: set, limit: 96 }).map(function (r) { return r.id; }), 'icon');
      body.appendChild(g);
      body.appendChild(note(c, 'Tip: search for anything. 3 900 icons are on this device, and they take any colour.'));
    }).catch(function () { ld.textContent = 'Icons are not available offline yet.'; });
  }
  function emojiTopic(c, host, q, title, limit, more) {
    var body = sec(c, host, title, more);
    var ld = loading(c, body);
    LE.assets.load('emoji').then(function () {
      ld.remove();
      var g = grid('sx-grid-6');
      lazyGrid(c, g, LE.assets.search(q, { set: 'emoji', limit: limit || 60 }).map(function (r) { return r.id; }), 'emoji');
      body.appendChild(g);
    }).catch(function () { ld.textContent = 'Emoji are not available offline yet.'; });
  }
  function emojis(c, host) {
    var topic = c.S.panelOpts.topic || EMOJI_TOPICS[0][0];
    var chips = c.h('<div class="sx-chips is-scroll"></div>');
    EMOJI_TOPICS.forEach(function (t) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (t[0] === topic) + '">' + c.esc(t[1]) + '</button>');
      b.onclick = function () { c.S.panelOpts.topic = t[0]; c.renderPanel(true); };
      chips.appendChild(b);
    });
    host.appendChild(chips);
    emojiTopic(c, host, topic, 'Emoji', 96);
  }
  function stickers(c, host, limit, more) {
    var body = sec(c, host, 'Stickers', more);
    var ld = loading(c, body);
    LE.assets.load('stickers').then(function () {
      ld.remove();
      var g = grid('sx-grid-3');
      lazyGrid(c, g, (limit ? STICKERS.slice(0, limit) : STICKERS).map(function (n) { return 'stickers:' + n; }), 'sticker');
      body.appendChild(g);
    }).catch(function () { ld.textContent = 'Stickers are not available offline yet.'; });
  }
  function frames(c, host, limit, more) {
    var body = sec(c, host, 'Photo frames', more);
    var g = grid('sx-grid-4');
    var list = limit ? FRAME_FIRST.map(function (id) { return MASKS.filter(function (m) { return m[0] === id; })[0]; }).slice(0, limit) : MASKS.slice(1);
    list.forEach(function (m) {
      var sp = c.shapeSpec(m[0]);
      g.appendChild(tile(c, sp ? '<span class="sx-frame-art">' + shapeThumb(c, sp, 48) + '</span>' : c.ic('frame'), m[1] + ' frame', function () { c.applyMask(m[0]); }));
    });
    body.appendChild(g);
    if (!limit) body.appendChild(note(c, 'Select a photo, then pick a frame. With nothing selected, your latest upload is placed in the frame.'));
    if (!limit && P._grids) P._grids(c, host);
  }
  /* ---------- The pieces of a puzzle or tile frame ----------
     Which pieces the selected photo shows (layer.maskCells: one character per piece, row by row, '1' shown, '0' hidden).
     A small plan of the frame: tap a piece to hide it or bring it back; Shuffle moves the hidden ones somewhere else;
     Show all brings every piece back. Drawn into `host` under the frames, in Edit photo > Frame shape and in
     Elements > Frames, and kept in step with the page (undo, another photo selected, another frame). */
  var PIECES = { host: null, bound: false };
  function pieceState(c, l) {
    var sp = l && l.type === 'image' && l.mask && l.mask !== 'none' ? c.shapeSpec(l.mask) : null;
    if (!sp || !sp.cells) return null;
    var g = sp.cells, n = g.cols * g.rows, shown = l.maskCells, i;
    if (typeof shown !== 'string' || shown.length !== n || shown.indexOf('1') < 0) {
      var a = [];
      for (i = 0; i < n; i++) a.push('1');
      g.missing.forEach(function (m) { a[m[0] * g.cols + m[1]] = '0'; });
      shown = a.join('');
    }
    return { cols: g.cols, rows: g.rows, n: n, shown: shown, hidden: n - shown.replace(/0/g, '').length };
  }
  /* The same number of hidden pieces in other places; from a full frame, about one piece in five. */
  function shufflePieces(st) {
    var k = Math.min(st.n - 1, st.hidden || Math.max(1, Math.round(st.n * 0.2))), out = st.shown;
    for (var t = 0; t < 12 && out === st.shown; t++) {
      var idx = [], a = [], i;
      for (i = 0; i < st.n; i++) { idx.push(i); a.push('1'); }
      for (i = 0; i < k; i++) { var j = i + Math.floor(Math.random() * (st.n - i)), sw = idx[i]; idx[i] = idx[j]; idx[j] = sw; a[idx[i]] = '0'; }
      out = a.join('');
    }
    return out;
  }
  function framePieces(c, host) {
    PIECES.host = host;
    if (!PIECES.bound && c.scene && c.scene.on) {
      PIECES.bound = true;
      var again = function () { var hst = PIECES.host; if (hst && hst.isConnected) drawPieces(c, hst); };
      c.scene.on('change', again); c.scene.on('history', again); c.scene.on('select', again);
    }
    drawPieces(c, host);
  }
  function drawPieces(c, host, focus, say) {
    var l = c.one(), st = pieceState(c, l), sig = st ? l.id + '|' + l.mask + '|' + st.shown : '';
    if (focus == null && !say && host.getAttribute('data-sig') === sig) return;
    host.setAttribute('data-sig', sig);
    host.innerHTML = '';
    if (!st) return;
    var box = c.h('<div class="sx-pieces" data-le-help="effects.pieces"><h4>Pieces that show</h4></div>');
    var ratio = Math.max(0.5, Math.min(2, (l.w / st.cols) / (l.h / st.rows)));
    var plan = c.h('<div class="sx-pieces-plan" role="group" aria-label="Pieces of the frame" style="grid-template-columns:repeat(' + st.cols + ',minmax(0,1fr));max-width:' + st.cols * 56 + 'px"></div>');
    var set = function (shown, at, words) { c.patch(l.id, { maskCells: shown }); drawPieces(c, host, at == null ? -1 : at, words); };
    for (var i = 0; i < st.n; i++) (function (k) {
      var on = st.shown.charAt(k) === '1';
      var b = c.h('<button type="button" class="sx-piece" aria-pressed="' + on + '" aria-label="Piece ' + (k + 1) + ' of ' + st.n + ', ' + (on ? 'shown' : 'hidden') + '" style="aspect-ratio:' + ratio.toFixed(3) + '"></button>');
      b.onclick = function () {
        if (on && st.n - st.hidden <= 1) { drawPieces(c, host, k, 'One piece always stays.'); return; }
        set(st.shown.slice(0, k) + (on ? '0' : '1') + st.shown.slice(k + 1), k);
      };
      plan.appendChild(b);
    })(i);
    box.appendChild(plan);
    var row = c.h('<div class="sx-row sx-pieces-acts"></div>');
    var sh = c.h('<button type="button" class="sx-chip" data-piece-act="shuffle">' + c.ic('shuffle') + '<span>Shuffle</span></button>');
    sh.onclick = function () { set(shufflePieces(st), -2); };
    var all = c.h('<button type="button" class="sx-chip" data-piece-act="all"' + (st.hidden ? '' : ' disabled') + '>' + c.ic('eye') + '<span>Show all</span></button>');
    all.onclick = function () { set(new Array(st.n + 1).join('1'), -2); };
    row.appendChild(sh); row.appendChild(all);
    box.appendChild(row);
    box.appendChild(c.h('<p class="sx-note is-muted" aria-live="polite">' + c.esc(say || (st.hidden ? st.hidden + ' of ' + st.n + ' hidden. Press a piece to hide it or bring it back.' : 'Press a piece to hide it. Shuffle chooses some for you.')) + '</p>'));
    host.appendChild(box);
    /* keep the keyboard where it was: on the piece just tapped, or on Shuffle */
    if (focus >= 0 && plan.children[focus]) plan.children[focus].focus({ preventScroll: true });
    else if (focus === -2) sh.focus({ preventScroll: true });
  }
  function searchAll(c, host, q) {
    var ld = loading(c, host);
    Promise.all(['lucide', 'phosphor', 'emoji', 'stickers'].map(function (s) { return LE.assets.load(s).catch(function () {}); })).then(function () {
      ld.remove();
      var lower = q.toLowerCase();
      var sh = c.shapeList().filter(function (s) { return s.name.toLowerCase().indexOf(lower) >= 0 || s.id.indexOf(lower) >= 0; });
      if (sh.length) {
        var gs = grid('sx-grid-4');
        sh.forEach(function (sp) { gs.appendChild(tile(c, shapeThumb(c, sp, 48), sp.name, function () { c.addShape(sp.id); }, { kind: 'shape', id: sp.id })); });
        sec(c, host, 'Shapes').appendChild(gs);
      }
      [['stickers', 'Stickers', 'sx-grid-3', 'sticker'], ['emoji', 'Emoji', 'sx-grid-6', 'emoji'], ['lucide', 'Icons · Lucide', 'sx-grid-6', 'icon'], ['phosphor', 'Icons · Phosphor', 'sx-grid-6', 'icon']].forEach(function (s) {
        var res = LE.assets.search(q, { set: s[0], limit: 48 });
        if (!res.length) return;
        var g = grid(s[2]);
        lazyGrid(c, g, res.map(function (r) { return r.id; }), s[3]);
        sec(c, host, s[1]).appendChild(g);
      });
      if (P._withIconsSearch) P._withIconsSearch(c, host, q);
      else if (!host.children.length) host.appendChild(note(c, 'Nothing found for “' + q + '”. Try a simpler word like heart, star or arrow.'));
    });
  }

  /* ---------- Text ---------- */
  P.text = {
    title: 'Text', eyebrow: 'Type & font combinations',
    render: function (c, body) {
      var add = c.h('<div class="sx-text-add"></div>');
      [['heading', 'Add a heading', 'sx-ta-h'], ['subheading', 'Add a subheading', 'sx-ta-s'], ['body', 'Add a little bit of body text', 'sx-ta-b']].forEach(function (t) {
        var b = c.h('<button type="button" class="sx-ta ' + t[2] + '">' + c.esc(t[1]) + '</button>');
        b.onclick = function () {
          var id = c.addText(Object.assign({}, TEXT[t[0]]));
          setTimeout(function () { c.startTextEdit(id); }, 0);
        };
        draggable(b, { kind: 'text', id: t[0] });
        add.appendChild(b);
      });
      body.appendChild(add);
      /* Fonts: one row with three samples; it opens the full font list (le-studio-fonts.js) with Back to here. */
      var fr = c.h('<button type="button" class="sx-fonts-row" data-le-help="text.fonts" aria-label="All fonts"><span class="sx-fonts-pv" aria-hidden="true"><i style="font-family:\'Instrument Serif\'">Aa</i><i style="font-family:Anton">Aa</i><i style="font-family:\'Great Vibes\'">Aa</i></span><span class="sx-fonts-l"><b>Fonts</b><small>Every font is on this device</small></span><span class="sx-fonts-go" aria-hidden="true">' + c.ic('right') + '</span></button>');
      fr.onclick = function () { c.openPanel('fonts', { back: 'text' }); };
      body.appendChild(fr);
      ['Instrument Serif', 'Anton', 'Great Vibes'].forEach(function (f) { if (LE.fonts && LE.fonts.ensurePreview) LE.fonts.ensurePreview(f).catch(function () {}); });
      var s = c.ui.section('Font combinations');
      var g = grid('sx-grid-2');
      COMBOS.forEach(function (cb) {
        var b = c.h('<button type="button" class="sx-combo' + (cb.dark ? ' is-dark' : '') + '" aria-label="' + c.esc(cb.name) + '"' + (cb.help ? ' data-le-help="' + cb.help + '"' : '') + '><span class="sx-combo-art">' + cb.preview + '</span><small>' + c.esc(cb.name) + '</small></button>');
        /* a heavy handler: one frame of the wait is painted first (LE.fb.run, docs/FEEDBACK.md) */
        b.onclick = function () { if (LE.fb && LE.fb.run) LE.fb.run(b, function () { return addCombo(c, cb); }); else addCombo(c, cb); };
        draggable(b, { kind: 'text', id: cb.id });
        g.appendChild(b);
        cb.layers.forEach(function (l) { if (LE.fonts && LE.fonts.ensurePreview) LE.fonts.ensurePreview(l.font).catch(function () {}); });
      });
      s.querySelector('.sx-sec-body').appendChild(g);
      body.appendChild(s);
      var m = c.ui.section('Meme captions');
      var mb = c.h('<button type="button" class="sx-combo sx-meme-btn"><span class="sx-combo-art"><b style="font-family:Anton;font-size:22px;color:#fff;-webkit-text-stroke:1px #000">TOP TEXT</b><b style="font-family:Anton;font-size:22px;color:#fff;-webkit-text-stroke:1px #000">BOTTOM TEXT</b></span><small>Classic meme</small></button>');
      mb.onclick = function () { c.openPanel('apps', { app: 'meme', back: 'text' }); };
      m.querySelector('.sx-sec-body').appendChild(mb);
      body.appendChild(m);
      body.appendChild(note(c, (c.say ? c.say('Double-click any text on the canvas to edit it in place. Text stays editable forever. It is only flattened when you download.', 'Double-tap any text on the canvas to type. Text stays editable forever. It is only flattened when you download.') : 'Double-click any text on the canvas to edit it in place. Text stays editable forever. It is only flattened when you download.')));
    }
  };

  /* ---------- Fonts ---------- */
  P.fonts = { title: 'Fonts', eyebrow: 'All fonts live on this device' };   /* le-studio-fonts.js */

  /* ---------- Photos (was Uploads) ---------- */
  /* One search over this device's photos and the free photos, Add photos and the drop zone, collection chips, grouped
     results with See all pages: le-studio-photos.js (module "photospanel", stubbed in le-studio-lazy.js until it loads). */
  P.uploads = {
    title: 'Photos', eyebrow: 'Yours and free photos',
    render: function (c, body, o) { if (typeof P._photos === 'function') return P._photos(c, body, o || {}); body.appendChild(note(c, 'Photos are loading. Open this panel again in a moment.')); },
    doc: function (c, body) { if (typeof P._photosDoc === 'function') P._photosDoc(c, body); }
  };

  /* ---------- Draw ---------- */
  P.draw = {
    title: 'Draw', eyebrow: 'Pen, marker, highlighter',
    /* WP4: the four tools as segmented tiles, a colour row, Size and Smoothing. No primary action here: Done is in the toolbar. */
    render: function (c, body) {
      if (needProject(c, body)) return;
      var d = c.S.draw, pk = LE.pk;
      if (!/^(pen|marker|highlighter|eraser)$/.test(c.scene.tool())) c.setDraw(d.mode || 'pen');
      var seg = pk.seg(pk.sticky(body), [['pen', 'Pen'], ['marker', 'Marker'], ['highlighter', 'Highlighter'], ['eraser', 'Eraser']].map(function (m) {
        return { id: m[0], label: m[1], icon: c.ic(m[0]), help: 'draw.' + m[0] };
      }), { value: c.scene.tool(), label: 'Drawing tool', onChange: function (id) { c.setDraw(id); c.renderToolbar(); } });
      seg.el.classList.add('sx-draw-modes');
      seg.el.querySelectorAll('button').forEach(function (b) { b.classList.add('sx-draw-mode'); });
      var cs = pk.section(body, { title: 'Colour', help: 'draw.color' });
      pk.swatches(cs, c.PALETTE.slice(0, 15), {
        value: d.color, label: 'Pen colour',
        onPick: function (col) { d.color = col; c.lsSet('le-studio-draw', d); c.renderToolbar(); },
        picker: function (anchor) { c.colorPop(anchor, { value: d.color, title: 'Pen color', onChange: function (v) { d.color = v; c.lsSet('le-studio-draw', d); c.renderToolbar(); } }); }
      });
      var ss = pk.section(body, { title: 'Stroke' });
      pk.slider(ss, { label: 'Size', min: 1, max: 60, value: d.width, reset: 6, help: 'draw.size', onInput: function (v) { d.width = v; c.lsSet('le-studio-draw', d); } });
      pk.slider(ss, { label: 'Smoothing', min: 0, max: 100, value: Math.round(d.smoothing * 100), reset: 55, unit: '%', help: 'draw.smoothing', onInput: function (v) { d.smoothing = v / 100; c.lsSet('le-studio-draw', d); } });
      body.appendChild(note(c, 'Each stroke is its own layer. Move, recolour or delete it later. The eraser removes whole strokes. Tap Done in the toolbar when you finish.'));
    }
  };

  /* ---------- Adjust ---------- */
  function noImage(c, body, what) {
    body.appendChild(c.ui.empty('Select a photo', 'Tap a photo on the canvas to ' + what + '.', c.S.project ? [{ label: 'Add a photo', gold: true, fn: function () { c.pickFiles('add'); } }] : [{ label: 'Open photo', gold: true, fn: function () { c.pickFiles('add'); } }, { label: 'Try sample', fn: function () { c.useSample(); } }]));
  }
  P.adjust = {
    title: 'Adjust', eyebrow: 'Live photo edits', select: true,
    render: function (c, body, o) {
      var img = c.targetImage();
      if (!img) return noImage(c, body, 'adjust it');
      var id = img.id;
      if (o.crop && c.scene.tool() !== 'crop') { o.crop = false; c.startCrop(id); }
      var quick = c.h('<div class="sx-quick"></div>');
      [['crop', 'Crop', function () { c.startCrop(id); }], ['rotate', 'Rotate', function () { c.patch(id, { rotation: ((c.L(id).rotation || 0) + 90) % 360 }); }], ['flip', 'Flip', function () { c.patch(id, { flipX: !c.L(id).flipX }); }], ['wand', 'Auto', function () { auto(c, id); }], ['compare', 'Compare', null]].forEach(function (q) {
        var b = c.h('<button type="button" class="sx-quick-btn" data-le-help="adjust.' + q[0] + '"' + (q[0] === 'compare' ? ' data-cmd="compareHold"' : '') + '>' + c.ic(q[0]) + '<span>' + q[1] + (q[0] === 'compare' ? ' (hold)' : '') + '</span></button>');
        if (q[2]) b.onclick = q[2];
        quick.appendChild(b);
      });
      body.appendChild(quick);
      var a = img.adjust || {};
      var sliders = [];
      /* Light stays in view; Color and Texture wait in folds (open when one of their sliders is in use). */
      c.ADJ.forEach(function (grp, gi) {
        var s = gi ? fold(c, grp[1], 'adjust.' + grp[0], { active: grp[2].some(function (def) { return !!a[def[0]]; }) }) : c.ui.section(grp[1]);
        grp[2].forEach(function (def) {
          var mul = def[5] || 1;
          var node = c.ui.slider({ label: def[1], min: def[2], max: def[3], step: def[4], mul: mul, value: a[def[0]] || 0, onInput: function (v, key) {
            var cur = c.L(id);
            if (!cur) return;
            var next = Object.assign({}, cur.adjust || {});
            next[def[0]] = v;
            c.patch(id, { adjust: next }, key);
          } });
          node.dataset.key = def[0];
          node.setAttribute('data-le-help', 'adjust.' + def[0]);
          sliders.push(node);
          s.querySelector('.sx-sec-body').appendChild(node);
        });
        body.appendChild(s);
      });
      var row = c.h('<div class="sx-row-between"></div>');
      row.appendChild(btn(c, 'Reset adjustments', 'reset', 'btn btn-ghost btn-sm sx-adj-reset', function () {
        /* Patches merge, so an empty object would change nothing: clear each key that is set. */
        var cur = (c.scene.layer(id) || {}).adjust || {}, cleared = {};
        Object.keys(cur).forEach(function (k) { cleared[k] = null; });
        c.patch(id, { adjust: cleared }); c.renderPanel(true);
      }));
      row.appendChild(btn(c, 'Filters', 'filters', 'btn btn-ghost btn-sm', function () { c.openPanel('filters'); }));
      body.appendChild(row);
      body.appendChild(note(c, (c.say ? c.say('Edits are live and non-destructive. Double-click a slider label to reset it.', 'Edits are live and non-destructive. Double-tap a slider label to reset it.') : 'Edits are live and non-destructive. Double-click a slider label to reset it.')));
    }
  };
  function auto(c, id) {
    var l = c.L(id);
    var m = c.mem[l.src];
    if (!m) return;
    var small = LE.fit(m.canvas, 160);
    var hst = LE.histogram(small);
    var total = 0, sum = 0, sat = 0;
    for (var i = 0; i < 256; i++) { var n = hst.r[i] + hst.g[i] + hst.b[i]; total += n; sum += n * i; }
    var mean = sum / Math.max(1, total);
    var data = small.getContext('2d').getImageData(0, 0, small.width, small.height).data;
    for (var j = 0; j < data.length; j += 16) { var mx = Math.max(data[j], data[j + 1], data[j + 2]), mn = Math.min(data[j], data[j + 1], data[j + 2]); sat += mx ? (mx - mn) / mx : 0; }
    sat /= Math.max(1, data.length / 16);
    var next = Object.assign({}, l.adjust || {}, {
      exposure: Math.round(c.clamp((118 - mean) / 160, -0.5, 0.5) * 100) / 100,
      contrast: 10, shadows: mean < 110 ? 14 : 6, highlights: mean > 150 ? -16 : -6,
      vibrance: sat < 0.35 ? 18 : 8, sharpness: 12
    });
    c.patch(id, { adjust: next });
    c.renderPanel(true);
    c.toast('Auto-enhanced. Fine-tune with the sliders');
  }

  /* ---------- Filters ---------- */
  var FILTER_NAMES = { vivid: 'Vivid', warm: 'Warm', cool: 'Cool', cinematic: 'Cinematic', mono: 'Mono', film: 'Film', fade: 'Fade', golden: 'Golden', noir: 'Noir', portrait: 'Portrait', vintage: 'Vintage' };
  var thumbCache = {};
  P.filters = {
    title: 'Filters', eyebrow: 'Looks with live thumbnails', select: true,
    render: function (c, body) {
      var img = c.targetImage();
      if (!img) return noImage(c, body, 'add a filter');
      var id = img.id;
      var f = img.filter || null;
      var inten = c.ui.slider({ label: 'Intensity', min: 0, max: 100, value: f ? (f.intensity == null ? 100 : f.intensity) : 100, reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) {
        var cur = c.L(id);
        if (cur && cur.filter) c.patch(id, { filter: { name: cur.filter.name, intensity: v } }, key);
      } });
      var g = grid('sx-grid-3 sx-filters');
      var m = c.mem[img.src];
      var src = null;
      if (m) {
        var cr = img.crop || { x: 0, y: 0, w: 1, h: 1 };
        var sw = m.canvas.width * cr.w, sh = m.canvas.height * cr.h;
        var s = Math.min(1, 220 / Math.max(sw, sh));
        src = document.createElement('canvas');
        src.width = Math.max(1, Math.round(sw * s));
        src.height = Math.max(1, Math.round(sh * s));
        src.getContext('2d').drawImage(m.canvas, m.canvas.width * cr.x, m.canvas.height * cr.y, sw, sh, 0, 0, src.width, src.height);
      }
      [['', 'Original']].concat(Object.keys(LE.presets.filters).map(function (n) { return [n, FILTER_NAMES[n] || n]; })).forEach(function (fl) {
        var on = (f && f.name) === fl[0] || (!f && !fl[0]);
        var b = c.h('<button type="button" class="sx-filter" aria-pressed="' + on + '" data-lazy="' + fl[0] + '"><span class="sx-filter-art"></span><small>' + c.esc(fl[1]) + '</small></button>');
        b.onclick = function () {
          var cur = c.L(id);
          var it = cur && cur.filter ? (cur.filter.intensity == null ? 100 : cur.filter.intensity) : 100;
          c.patch(id, { filter: fl[0] ? { name: fl[0], intensity: it } : null });
          g.querySelectorAll('.sx-filter').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        };
        g.appendChild(b);
      });
      body.appendChild(inten);
      body.appendChild(g);
      var key = img.src + '|' + JSON.stringify(img.crop || null);
      c.ui.lazy(g, function (n) {
        var name = n.getAttribute('data-lazy');
        var art = n.querySelector('.sx-filter-art');
        if (!src) return;
        var ck = key + '|' + name;
        function show(url) { art.style.backgroundImage = 'url(' + url + ')'; }
        if (thumbCache[ck]) { show(thumbCache[ck]); return; }
        if (!name) { thumbCache[ck] = src.toDataURL('image/jpeg', 0.8); show(thumbCache[ck]); return; }
        LE.applySteps(src, [{ operation: 'filter', parameters: { name: name, intensity: 100 } }]).then(function (r) {
          thumbCache[ck] = r.canvas.toDataURL('image/jpeg', 0.8);
          show(thumbCache[ck]);
        }).catch(function () {});
      });
      body.appendChild(note(c, 'Filters stack with your adjustments and can be changed or removed at any time.'));
    }
  };

  /* ---------- Effects ---------- */
  var BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Color dodge'], ['color-burn', 'Color burn'], ['hard-light', 'Hard light'], ['soft-light', 'Soft light'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity']];
  P.effects = {
    title: 'Effects', eyebrow: 'Shadow, outline, shape', select: true,
    render: function (c, body) {
      var ids = c.sel();
      if (!ids.length) { body.appendChild(c.ui.empty('Select something', 'Effects apply to the selected text, photo, shape or sticker.')); return; }
      var l = c.L(ids[0]);
      var s1 = c.ui.section('Shadow');
      s1.setAttribute('data-le-help', 'effects.shadow');
      var g = grid('sx-grid-3');
      /* Text shows the shadow on "Aa"; a photo (or a shape, a sticker) on a small picture of itself, so the tile shows what it does. */
      var boxy = l.type !== 'text', thumb = l.type === 'image' && l.src ? c.thumbUrl(l.src) : null;
      c.SHADOWS.forEach(function (sh) {
        var on = JSON.stringify(l.shadow || null) === JSON.stringify(sh[2]);
        var s0 = sh[2], bs = s0 ? Math.round(s0.x / 3) + 'px ' + Math.round(s0.y / 3) + 'px ' + Math.round(s0.blur / 3) + 'px ' + s0.color : 'none';
        var art = boxy ? '<i class="sx-fx-box" style="box-shadow:' + bs + '"></i>' : '<i>Aa</i>';
        var b = c.h('<button type="button" class="sx-fx' + (boxy ? ' is-box' : '') + '" data-le-help="effects.shadow.' + sh[0] + '" aria-pressed="' + on + '"><span class="sx-fx-art sx-fx-' + sh[0] + '">' + art + '</span><small>' + sh[1] + '</small></button>');
        if (thumb) thumb.then(function (u) { var i = b.querySelector('.sx-fx-box'); if (u && i) i.style.backgroundImage = 'url("' + u + '")'; });
        b.onclick = function () { c.patch(ids, { shadow: sh[2] ? Object.assign({}, sh[2], { blur: sh[2].blur * k(c), x: sh[2].x * k(c), y: sh[2].y * k(c) }) : null }); c.renderPanel(true); };
        g.appendChild(b);
      });
      s1.querySelector('.sx-sec-body').appendChild(g);
      if (l.shadow) {
        var sb = s1.querySelector('.sx-sec-body');
        sb.appendChild(c.ui.swatchBtn(l.shadow.color, 'Shadow color', function (b) {
          c.colorPop(b, { value: l.shadow.color, title: 'Shadow color', onChange: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { shadow: Object.assign({}, cur.shadow, { color: v }) }, key); } });
        }));
        [['blur', 'Blur', 0, 120], ['x', 'Offset X', -100, 100], ['y', 'Offset Y', -100, 100]].forEach(function (d) {
          sb.appendChild(c.ui.slider({ label: d[1], min: d[2], max: d[3], value: Math.round(l.shadow[d[0]] / k(c)), onInput: function (v, key) {
            var cur = c.L(ids[0]);
            var next = Object.assign({}, cur.shadow);
            next[d[0]] = v * k(c);
            c.patch(ids, { shadow: next }, key);
          } }));
        });
      }
      body.appendChild(s1);
      if (l.type === 'text') textEffects(c, body, ids, l);
      if (l.type === 'image') imageEffects(c, body, ids, l);
      var s3 = c.ui.section('Layer');
      var sb3 = s3.querySelector('.sx-sec-body');
      sb3.appendChild(help(c.ui.slider({ label: 'Transparency', min: 0, max: 100, value: Math.round((l.opacity == null ? 1 : l.opacity) * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { c.patch(ids, { opacity: v / 100 }, key); } }), 'effects.opacity'));
      body.appendChild(s3);
      /* Blend & rotation: every blend mode at once, each tile a real preview of that mode. */
      var s4 = c.ui.section('Blend & rotation');
      s4.setAttribute('data-le-help', 'effects.layer');
      var sb4 = s4.querySelector('.sx-sec-body');
      var bg4 = fxGrid('sxev-grid-4', 'Blend mode', 'effects.blend');
      BLENDS.forEach(function (b) {
        bg4.appendChild(fxTile(b[1], (l.blend || 'source-over') === b[0], function (x, w, h) {
          var gr = x.createLinearGradient(0, 0, w, h);
          gr.addColorStop(0, '#2F5D8A'); gr.addColorStop(0.5, '#E9B872'); gr.addColorStop(1, '#3C7A5A');
          x.fillStyle = gr; x.fillRect(0, 0, w, h);
          x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(w * 0.75, h * 0.3, h * 0.22, 0, 7); x.fill();
          x.globalCompositeOperation = b[0];
          x.fillStyle = '#E8505B'; x.font = '800 ' + Math.round(h * 0.55) + 'px system-ui, sans-serif';
          x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Aa', w / 2, h * 0.55);
        }, function () { c.patch(ids, { blend: b[0] }); c.renderPanel(true); }, 'effects.blend.' + b[0]));
      });
      sb4.appendChild(bg4);
      sb4.appendChild(help(c.ui.slider({ label: 'Rotation', min: -180, max: 180, value: Math.round(((l.rotation || 0) + 540) % 360 - 180), fmt: function (v) { return v + '°'; }, onInput: function (v, key) { c.patch(ids, { rotation: (v + 360) % 360 }, key); } }), 'effects.rotation'));
      body.appendChild(s4);
    }
  };
  function help(node, id) { node.setAttribute('data-le-help', id); return node; }
  /* Visual preset tiles: a small canvas drawn with the real effect, label below, pressed state. */
  function fxGrid(cls, label, helpId) {
    var g = document.createElement('div');
    g.className = 'sxev-grid ' + cls;
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
    if (helpId) g.setAttribute('data-le-help', helpId);
    return g;
  }
  function fxInk() {
    var cs = getComputedStyle(document.documentElement);
    return { text: (cs.getPropertyValue('--text') || '#17131F').trim() || '#17131F', primary: (cs.getPropertyValue('--primary') || '#6B4EFF').trim() || '#6B4EFF' };
  }
  function fxTile(label, on, draw, onClick, helpId) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sxev-tile';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (helpId) b.setAttribute('data-le-help', helpId);
    var cv = document.createElement('canvas');
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = 96, H = 60;
    cv.width = W * dpr; cv.height = H * dpr; cv.setAttribute('aria-hidden', 'true');
    var x = cv.getContext('2d');
    if (x) { x.scale(dpr, dpr); try { draw(x, W, H, fxInk()); } catch (e) {} }
    var s = document.createElement('small'); s.textContent = label;
    b.appendChild(cv); b.appendChild(s);
    b.onclick = onClick;
    return b;
  }
  function fxWord(x, w, h, size) { x.font = '800 ' + size + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; }
  var OUTLINES = [['none', 'None', 0, null], ['thin', 'Thin', 2, '#17131F'], ['bold', 'Bold', 5, '#17131F'], ['heavy', 'Heavy', 10, '#17131F'], ['white', 'White', 6, '#FFFFFF'], ['pop', 'Pop', 6, '#E8505B']];
  var HIGHLIGHTS = [
    ['none', 'None', null],
    ['line', 'Each line', { shape: 'line', radius: 12, padding: 18, padY: 0, soft: 0, opacity: 1, tilt: 0 }],
    ['block', 'One box', { shape: 'block', radius: 16, padding: 24, padY: 12, soft: 0, opacity: 1, tilt: 0 }],
    ['marker', 'Marker', { shape: 'marker', radius: 4, padding: 10, padY: 0, soft: 0, opacity: 0.9, tilt: 0 }],
    ['glow', 'Soft glow', { shape: 'block', radius: 999, padding: 30, padY: 16, soft: 28, opacity: 0.85, tilt: 0 }],
    ['tilt', 'Tilted', { shape: 'block', radius: 6, padding: 22, padY: 8, soft: 0, opacity: 1, tilt: -4 }]
  ];
  var CURVES = [['none', 'None', 0], ['gentle', 'Gentle', 100], ['arch', 'Arch', 200], ['round', 'Round', 320], ['dip', 'Dip', -160]];
  function setCurve(c, ids, deg, key) {
    var cur = c.L(ids[0]);
    var p = { curve: deg };
    if (deg && cur.h < cur.w * 0.6) { p.h = cur.w * 0.8; p.y = cur.y - (p.h - cur.h) / 2; }
    c.patch(ids, p, key);
  }
  function textEffects(c, body, ids, l) {
    var st = l.stroke || { width: 0, color: '#17131F' };
    var s = c.ui.section('Outline');
    s.setAttribute('data-le-help', 'effects.outline');
    var sb = s.querySelector('.sx-sec-body');
    var og = fxGrid('sxev-grid-3', 'Outline style');
    var curW = Math.round((st.width || 0) / k(c));
    OUTLINES.forEach(function (o) {
      var on = o[2] ? (curW === o[2] && String(st.color).toUpperCase() === o[3]) : !curW;
      og.appendChild(fxTile(o[1], on, function (x, w, h, ink) {
        fxWord(x, w, h, 30);
        if (o[2]) { x.lineJoin = 'round'; x.lineWidth = o[2] * 1.2; x.strokeStyle = o[3]; x.strokeText('Aa', w / 2, h / 2 + 2); }
        x.fillStyle = o[3] === '#FFFFFF' || o[3] === '#E8505B' ? '#17131F' : (o[2] ? '#F2D594' : ink.text);
        if (o[3] === '#E8505B') x.fillStyle = '#FFFFFF';
        x.fillText('Aa', w / 2, h / 2 + 2);
      }, function () { c.patch(ids, { stroke: o[2] ? { width: o[2] * k(c), color: o[3] } : null }); c.renderPanel(true); }, 'effects.outline.' + o[0]));
    });
    sb.appendChild(og);
    sb.appendChild(c.ui.slider({ label: 'Thickness', min: 0, max: 40, value: Math.round((st.width || 0) / k(c)), onInput: function (v, key) {
      var cur = c.L(ids[0]);
      var next = Object.assign({ color: '#17131F' }, cur.stroke || {}, { width: v * k(c) });
      c.patch(ids, { stroke: v ? next : null }, key);
    } }));
    sb.appendChild(c.ui.swatchBtn(st.color, 'Outline color', function (b) {
      c.colorPop(b, { value: st.color, title: 'Outline color', onChange: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { stroke: Object.assign({ width: 3 * k(c) }, cur.stroke || {}, { color: v }) }, key); } });
    }));
    body.appendChild(s);
    var bg = l.background;
    var s2 = c.ui.section('Highlight behind text');
    s2.setAttribute('data-le-help', 'effects.textbg');
    var b2 = s2.querySelector('.sx-sec-body');
    var hg = fxGrid('sxev-grid-3', 'Highlight style');
    var hlCol = bg ? bg.color : '#F2D594';
    HIGHLIGHTS.forEach(function (p) {
      var v = p[2], on;
      if (!v) on = !bg;
      else on = !!bg && (bg.shape || 'line') === v.shape && Math.round(bg.tilt || 0) === v.tilt && (Math.round((bg.soft || 0) / k(c)) > 0) === (v.soft > 0);
      hg.appendChild(fxTile(p[1], on, function (x, w, h, ink) {
        fxWord(x, w, h, 15);
        var lines = ['Big', 'news'], lh = 18, y0 = h / 2 - lh / 2 + 1;
        if (v) {
          x.save();
          x.globalAlpha = v.opacity;
          x.fillStyle = hlCol;
          if (v.soft) { x.shadowColor = hlCol; x.shadowBlur = 10; }
          x.translate(w / 2, h / 2); x.rotate(v.tilt * Math.PI / 180); x.translate(-w / 2, -h / 2);
          var rr = function (rx, ry, rw, rh, r) { r = Math.min(r, rh / 2, rw / 2); x.beginPath(); x.moveTo(rx + r, ry); x.arcTo(rx + rw, ry, rx + rw, ry + rh, r); x.arcTo(rx + rw, ry + rh, rx, ry + rh, r); x.arcTo(rx, ry + rh, rx, ry, r); x.arcTo(rx, ry, rx + rw, ry, r); x.closePath(); x.fill(); };
          if (v.shape === 'block') rr(w / 2 - 30, y0 - 12, 60, lh * 2 + 6, v.radius / 3);
          else lines.forEach(function (t, i) { var tw = x.measureText(t).width; var mk = v.shape === 'marker'; rr(w / 2 - tw / 2 - 5, y0 + i * lh - (mk ? 1 : 8), tw + 10, mk ? 8 : 16, v.radius / 3); });
          x.restore();
        }
        x.fillStyle = v ? '#17131F' : ink.text;
        lines.forEach(function (t, i) { x.fillText(t, w / 2, y0 + i * lh); });
      }, function () {
        if (!v) c.patch(ids, { background: null });
        else c.patch(ids, { background: { color: hlCol, shape: v.shape, radius: v.radius >= 999 ? 999 : v.radius * k(c), padding: v.padding * k(c), padY: v.padY * k(c), soft: v.soft * k(c), opacity: v.opacity, tilt: v.tilt } });
        c.renderPanel(true);
      }, 'effects.textbg.' + p[0]));
    });
    b2.appendChild(hg);
    if (bg) {
      b2.appendChild(c.ui.swatchBtn(bg.color, 'Highlight color', function (b) {
        c.colorPop(b, { value: bg.color, title: 'Highlight color', onChange: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { background: Object.assign({}, cur.background, { color: v }) }, key); } });
      }));
      b2.appendChild(c.ui.slider({ label: 'Roundness', min: 0, max: 100, value: bg.radius >= 999 ? 100 : Math.round(bg.radius / k(c) / 0.6), onInput: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { background: Object.assign({}, cur.background, { radius: v >= 100 ? 999 : v * 0.6 * k(c) }) }, key); } }));
      var setBg = function (o, key) { var cur = c.L(ids[0]); c.patch(ids, { background: Object.assign({}, cur.background, o) }, key); };
      var shRow = c.h('<div class="sxtf-row"><span class="sxtf-lab">Shape</span></div>');
      b2.appendChild(shRow);
      LE.pk.chips(shRow, [{ id: 'line', label: 'Each line' }, { id: 'block', label: 'One box' }, { id: 'marker', label: 'Marker' }], { value: bg.shape || 'line', label: 'Highlight shape', onChange: function (id) { setBg({ shape: id }); c.renderPanel(true); } }).el.classList.add('sxtf-chips');
      b2.appendChild(c.ui.slider({ label: 'Spread sideways', min: 0, max: 120, value: Math.round(bg.padding / k(c)), onInput: function (v, key) { setBg({ padding: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Spread up and down', min: 0, max: 120, value: Math.round((bg.padY || 0) / k(c)), reset: 0, onInput: function (v, key) { setBg({ padY: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Softness', min: 0, max: 100, value: Math.round((bg.soft || 0) / k(c)), reset: 0, onInput: function (v, key) { setBg({ soft: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Opacity', min: 5, max: 100, value: Math.round((bg.opacity == null ? 1 : bg.opacity) * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { setBg({ opacity: v / 100 }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Tilt', min: -15, max: 15, value: Math.round(bg.tilt || 0), reset: 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { setBg({ tilt: v }, key); } }));
    }
    body.appendChild(s2);
    var s3 = c.ui.section('Curve');
    s3.setAttribute('data-le-help', 'effects.curve');
    var cg = fxGrid('sxev-grid-3', 'Curve preset');
    CURVES.forEach(function (cv) {
      cg.appendChild(fxTile(cv[1], Math.round(l.curve || 0) === cv[2], function (x, w, h, ink) {
        var word = 'CURVED', deg = cv[2];
        x.fillStyle = ink.text; fxWord(x, w, h, 14);
        if (!deg) { x.fillText(word, w / 2, h / 2); return; }
        var ang = Math.min(Math.abs(deg), 340) * Math.PI / 180, tot = x.measureText(word).width, r = tot / ang, up = deg > 0;
        var cy = up ? h * 0.3 + r : h * 0.7 - r;
        var a = -tot / r / 2;
        for (var i = 0; i < word.length; i++) {
          var cw = x.measureText(word[i]).width, mid = a + cw / r / 2;
          x.save(); x.translate(w / 2 + Math.sin(mid) * r, up ? cy - Math.cos(mid) * r : cy + Math.cos(mid) * r);
          x.rotate(up ? mid : -mid); x.fillText(word[i], 0, 0); x.restore();
          a += cw / r;
        }
      }, function () { setCurve(c, ids, cv[2]); c.renderPanel(true); }, 'effects.curve.' + cv[0]));
    });
    s3.querySelector('.sx-sec-body').appendChild(cg);
    s3.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Curve', min: -100, max: 100, value: Math.round((l.curve || 0) / 4), fmt: function (v) { return v; }, onInput: function (v, key) { setCurve(c, ids, v * 4, key); } }));
    body.appendChild(s3);
    ((P._hooks || {}).textEffects || []).forEach(function (f) { try { f(c, body, ids, l); } catch (e) { if (window.console) console.error(e); } });   /* a failing hook must not take the rest of the panel down. Poster type (le-studio-textfx.js) */
  }
  function imageEffects(c, body, ids, l) {
    var s = fold(c, 'Corners & border', 'effects.corners', { active: !!l.radius || !!(l.border && l.border.width) });
    var sb = s.querySelector('.sx-sec-body');
    var m = Math.min(l.w, l.h);
    sb.appendChild(help(c.ui.slider({ label: 'Corners', min: 0, max: 50, value: Math.round((l.radius || 0) / m * 100), fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { radius: v / 100 * Math.min(cur.w, cur.h) }, key); } }), 'effects.radius'));
    var bd = l.border || { width: 0, color: '#FFFFFF' };
    sb.appendChild(help(c.ui.slider({ label: 'Border', min: 0, max: 60, value: Math.round((bd.width || 0) / k(c)), onInput: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { border: v ? Object.assign({ color: '#FFFFFF' }, cur.border || {}, { width: v * k(c) }) : null }, key); } }), 'effects.border'));
    sb.appendChild(c.ui.swatchBtn(bd.color, 'Border colour', function (b) {
      c.colorPop(b, { value: bd.color, title: 'Border colour', onChange: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { border: Object.assign({ width: 8 * k(c) }, cur.border || {}, { color: v }) }, key); } });
    }));
    body.appendChild(s);
    var s2 = fold(c, 'Frame shape', 'effects.mask', { help: 'effects.mask', active: !!l.mask && l.mask !== 'none' });
    var fb = s2.querySelector('.sx-sec-body');
    /* None first, with its word beside the icon; then each group under its name. */
    var off = c.h('<button type="button" class="sx-chip sx-frame-none" aria-pressed="' + (!l.mask || l.mask === 'none') + '">' + c.ic('x') + '<span>No frame</span></button>');
    off.onclick = function () { c.patch(ids, { mask: 'none', maskCells: '' }); c.renderPanel(true); };
    fb.appendChild(off);
    FRAME_GROUPS.forEach(function (fg) {
      fb.appendChild(c.h('<h4 class="sx-frame-group">' + c.esc(fg[1]) + '</h4>'));
      var g = grid('sx-grid-4'), here = false;
      framesIn(fg[0]).forEach(function (mk) {
        var sp = c.shapeSpec(mk[0]);
        if (l.mask === mk[0]) here = true;
        var b = c.h('<button type="button" class="sx-tile" aria-pressed="' + (l.mask === mk[0]) + '" aria-label="' + c.esc(mk[1]) + '" title="' + c.esc(mk[1]) + '">' + (sp ? '<span class="sx-frame-art">' + shapeThumb(c, sp, 40) + '</span>' : c.ic('frame')) + '</button>');
        /* another frame starts from its own pieces */
        b.onclick = function () { c.patch(ids, { mask: mk[0], maskCells: '' }); c.renderPanel(true); };
        g.appendChild(b);
      });
      fb.appendChild(g);
      /* the pieces of a puzzle or tile frame, right under its group (one photo selected) */
      if (here && ids.length === 1) { var ph = c.h('<div class="sx-pieces-slot"></div>'); fb.appendChild(ph); framePieces(c, ph); }
    });
    body.appendChild(s2);
  }

  /* ---------- Edit (type-specific properties) ---------- */
  var EDIT_SIG = { id: null, sig: '' };
  function editSig(l) {
    if (l && l.type === 'text') return JSON.stringify([Math.round(l.size), l.font, l.align, l.letterSpacing, l.lineHeight]);   /* toolbar, corner drag */
    return l && l.type === 'shape' ? JSON.stringify([l.shape, l.fill, l.stroke, l.params, l.radius]) : '';
  }
  P.edit = {
    title: function (c) { var l = c.one(); return l ? ({ shape: 'Edit shape', svg: 'Edit graphic', path: 'Edit drawing', text: 'Edit text', image: 'Edit photo', group: 'Group' })[l.type] || 'Edit' : 'Edit'; }, eyebrow: 'Properties', select: true,
    /* A shape changed from outside the panel (the toolbar, undo, redo, another panel): its controls are drawn again with the
       new values. A change made here already shows in its own control (live swatches follow too), so it is left alone. */
    doc: function (c) {
      var l = c.one();
      var sig = editSig(l);
      if (!l || (l.type !== 'shape' && l.type !== 'text') || sig === EDIT_SIG.sig || EDIT_SIG.id !== l.id) { if (c.syncSwatches) c.syncSwatches(); return; }
      var here = c.E.panel.contains(document.activeElement) || !c.E.pop.hidden;
      if (here && Date.now() - (c.S.jumpAt || 0) > 1500) { EDIT_SIG.sig = sig; if (c.syncSwatches) c.syncSwatches(); return; }
      c.renderPanel(true);
    },
    render: function (c, body) {
      var l = c.one();
      EDIT_SIG.id = l ? l.id : null; EDIT_SIG.sig = editSig(l);
      if (!l) { body.appendChild(c.ui.empty('Select one item', 'Pick a shape, sticker, drawing or text to edit its properties.')); return; }
      var ids = [l.id];
      if (l.type === 'shape') {
        /* The fill control (Solid · Gradient · Pattern, le-studio-shapefill.js); the plain one below until it is here. */
        if (P._shapeFill) P._shapeFill(c, body, l, ids);
        else (function () {
        var s = c.ui.section('Fill');
        s.setAttribute('data-le-help', 'edit.fill');
        var sb = s.querySelector('.sx-sec-body');
        var fill = l.fill || { type: 'solid', color: '#7457F0' };
        sb.appendChild(c.ui.seg([['solid', 'Solid'], ['linear', 'Linear'], ['radial', 'Radial'], ['none', 'None']], fill.type, function (t) {
          var cur = c.L(l.id).fill || {};
          var cols = cur.colors && cur.colors.length > 1 ? cur.colors : [cur.color || '#7457F0', '#E0668E'];
          c.patch(ids, { fill: t === 'solid' ? { type: 'solid', color: cur.color || cols[0] } : t === 'none' ? { type: 'none' } : { type: t, colors: cols, angle: cur.angle || 45 } });
          c.renderPanel(true);
        }, 'sx-seg-sm'));
        var liveFill = function () { var x = c.L(l.id); return (x && x.fill && x.fill.color) || fill.color; };
        if (fill.type === 'solid') sb.appendChild(c.ui.swatchBtn(liveFill, 'Fill color', function (b) { c.colorPop(b, { value: liveFill(), title: 'Fill', onChange: function (v, key) { c.patch(ids, { fill: { type: 'solid', color: v } }, key); } }); }));
        else if (fill.type === 'linear' || fill.type === 'radial') {
          var stops = c.h('<div class="sx-stops"></div>');
          (fill.colors || []).forEach(function (col, i) {
            stops.appendChild(c.ui.swatchBtn(col, 'Stop ' + (i + 1), function (b) { c.colorPop(b, { value: col, title: 'Gradient stop', onChange: function (v, key) { var cur = c.L(l.id).fill; var cols = cur.colors.slice(); cols[i] = v; c.patch(ids, { fill: Object.assign({}, cur, { colors: cols }) }, key); } }); }));
          });
          var add = c.h('<button type="button" class="sx-iconbtn has-label" aria-label="Add color stop" title="Add a colour stop">' + c.ic('plus') + '<span>Add</span></button>');
          add.onclick = function () { var cur = c.L(l.id).fill; if (cur.colors.length >= 5) return; c.patch(ids, { fill: Object.assign({}, cur, { colors: cur.colors.concat(['#F2D594']) }) }); c.renderPanel(true); };
          stops.appendChild(add);
          sb.appendChild(stops);
          if (fill.type === 'linear') sb.appendChild(c.ui.slider({ label: 'Angle', min: 0, max: 360, value: fill.angle || 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { var cur = c.L(l.id).fill; c.patch(ids, { fill: Object.assign({}, cur, { angle: v }) }, key); } }));
          var pre = c.h('<div class="sx-swatches"></div>');
          c.GRADIENTS.forEach(function (g) {
            var b = c.h('<button type="button" class="sx-chip-color" aria-label="Gradient"></button>');
            b.style.background = 'linear-gradient(135deg,' + g.join(',') + ')';
            b.onclick = function () { var cur = c.L(l.id).fill; c.patch(ids, { fill: { type: cur.type, colors: g.slice(), angle: cur.angle || 45 } }); c.renderPanel(true); };
            pre.appendChild(b);
          });
          sb.appendChild(pre);
        }
        body.appendChild(s);
        })();
        var st = l.stroke || { width: 0, color: '#17131F' };
        var liveStroke = function () { var x = c.L(l.id); return (x && x.stroke && x.stroke.color) || st.color || '#17131F'; };
        /* A line is all border: open. A filled shape's border waits in a fold until it has one. */
        var s2 = fold(c, 'Border', 'edit.border', { help: 'edit.border', active: !!st.width || c.isOpenShape(l.shape) });
        var b2 = s2.querySelector('.sx-sec-body');
        b2.appendChild(c.ui.slider({ label: 'Weight', min: 0, max: 80, value: Math.round(st.width || 0), onInput: function (v, key) { var cur = c.L(l.id).stroke || { color: '#17131F' }; c.patch(ids, { stroke: v ? Object.assign({}, cur, { width: v }) : (c.isOpenShape(l.shape) ? Object.assign({}, cur, { width: 1 }) : null) }, key); } }));
        b2.appendChild(c.ui.swatchBtn(liveStroke, 'Border color', function (b) { c.colorPop(b, { value: liveStroke(), title: 'Border color', onChange: function (v, key) { var cur = c.L(l.id).stroke || { width: 4 }; c.patch(ids, { stroke: Object.assign({}, cur, { color: v, width: cur.width || 4 }) }, key); } }); }));
        b2.appendChild(c.ui.seg([['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']], !st.dash ? 'solid' : st.dash[0] < 1 ? 'dot' : 'dash', function (v) {
          var cur = c.L(l.id).stroke || { color: '#17131F', width: 4 };
          var w = cur.width || 4;
          c.patch(ids, { stroke: Object.assign({}, cur, { width: w, cap: v === 'dot' ? 'round' : cur.cap, dash: v === 'solid' ? null : v === 'dash' ? [w * 3, w * 2] : [0.01, w * 2] }) });
        }, 'sx-seg-sm'));
        body.appendChild(s2);
        var sp = c.shapeSpec(l.shape);
        var keys = sp ? Object.keys(sp.editable || {}).filter(function (kk) { return typeof sp.editable[kk].default === 'number'; }) : [];
        if (keys.length || /rect/.test(l.shape)) {
          var s3 = fold(c, 'Shape details', 'edit.shape', { help: 'edit.shape', active: !!l.radius || !!(l.params && Object.keys(l.params).length) });
          keys.forEach(function (kk) {
            var e = sp.editable[kk];
            var val = l.params && l.params[kk] != null ? l.params[kk] : e.default;
            var span = e.max - e.min;
            var step = span <= 2 ? 0.01 : 1;
            s3.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: kk.replace(/([A-Z])/g, ' $1').replace(/^./, function (x) { return x.toUpperCase(); }), min: e.min, max: e.max, step: step, value: val, reset: e.default, onInput: function (v, key) { var cur = c.L(l.id); var p = Object.assign({}, cur.params || {}); p[kk] = v; c.patch(ids, { params: p }, key); } }));
          });
          if (l.shape === 'rectangle' || l.shape === 'rect') s3.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Corner radius', min: 0, max: Math.round(Math.min(l.w, l.h) / 2), value: Math.round(l.radius || 0), onInput: function (v, key) { c.patch(ids, { radius: v }, key); } }));
          body.appendChild(s3);
        }
      } else if (l.type === 'svg') {
        var s4 = c.ui.section('Graphic');
        var tint = /^(lucide|phosphor):/.test(l.assetId || '');
        if (tint) s4.querySelector('.sx-sec-body').appendChild(c.ui.swatchBtn(l.color || '#17131F', 'Color', function (b) { c.colorPop(b, { value: l.color, title: 'Icon color', onChange: function (v, key) { c.patch(ids, { color: v }, key); } }); }));
        if (/^lucide:/.test(l.assetId || '')) s4.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Stroke width', min: 0.5, max: 4, step: 0.25, value: l.strokeWidth || 2, reset: 2, onInput: function (v, key) { c.patch(ids, { strokeWidth: v }, key); } }));
        var illus = /^illus:/.test(l.assetId || '');   /* illustrations have their own Colours section (le-illustrations.js) */
        if (!tint && !illus) s4.querySelector('.sx-sec-body').appendChild(note(c, 'Emoji and stickers keep their original colors. Use Effects for shadows and transparency.'));
        if (!illus) body.appendChild(s4);
        /* Hook "editSvg": extra sections for an svg layer. A module pushes fn(ctx, body, layer, ids) onto P._hooks.editSvg. */
        ((P._hooks && P._hooks.editSvg) || []).forEach(function (fn) { try { fn(c, body, l, ids); } catch (e) { /* a broken add-on must not blank the panel */ } });
      } else if (l.type === 'path') {
        var s5 = c.ui.section('Ink');
        var b5 = s5.querySelector('.sx-sec-body');
        b5.appendChild(c.ui.swatchBtn(l.color, 'Ink color', function (b) { c.colorPop(b, { value: l.color, title: 'Ink color', onChange: function (v, key) { c.patch(ids, { color: v }, key); } }); }));
        b5.appendChild(c.ui.slider({ label: 'Width', min: 1, max: 120, value: Math.round(l.width), onInput: function (v, key) { c.patch(ids, { width: v }, key); } }));
        b5.appendChild(c.ui.slider({ label: 'Smoothing', min: 0, max: 100, value: Math.round((l.smoothing == null ? 0.5 : l.smoothing) * 100), onInput: function (v, key) { c.patch(ids, { smoothing: v / 100 }, key); } }));
        body.appendChild(s5);
      } else if (l.type === 'text') {
        /* Changing the words comes first, so a phone sheet shows it without scrolling. */
        body.appendChild(btn(c, 'Edit words', 'text', 'btn btn-ghost sx-block sx-edit-words', function () { c.startTextEdit(l.id); }));
        var s6 = c.ui.section('Font');
        var b6 = s6.querySelector('.sx-sec-body');
        var fb = c.h('<button type="button" class="sx-font-pick" aria-label="Font: ' + c.esc(l.font) + '. Change font"><span style="font-family:' + c.esc(c.fontCss(l.font)) + '">' + c.esc(l.font) + '</span>' + c.ic('right') + '</button>');
        fb.onclick = function () { c.openPanel('fonts', { back: 'edit' }); };
        b6.appendChild(fb);
        b6.appendChild(help(c.ui.slider({ label: 'Size', min: 6, max: 600, value: Math.round(l.size), onInput: function (v, key) { c.patch(ids, { size: v }, key); } }), 'edit.size'));
        var sp6 = fold(c, 'Spacing', 'edit.spacing', { help: 'edit.spacing', active: !!l.letterSpacing || (l.lineHeight != null && Math.abs(l.lineHeight - 1.2) > 0.001) });
        sp6.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Letter spacing', min: -10, max: 60, value: Math.round((l.letterSpacing || 0) / l.size * 100), onInput: function (v, key) { var cur = c.L(l.id); c.patch(ids, { letterSpacing: v / 100 * cur.size }, key); } }));
        sp6.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Line height', min: 70, max: 250, value: Math.round((l.lineHeight || 1.2) * 100), reset: 120, fmt: function (v) { return (v / 100).toFixed(2); }, onInput: function (v, key) { c.patch(ids, { lineHeight: v / 100 }, key); } }));
        b6.appendChild(c.ui.seg([['left', 'Left', 'alignL'], ['center', 'Center', 'alignC'], ['right', 'Right', 'alignR']], l.align || 'center', function (v) { c.patch(ids, { align: v }); }, 'sx-seg-sm'));
        b6.appendChild(c.ui.swatchBtn(l.fill || l.color, 'Text color', function (b) { c.colorPop(b, { value: l.fill || l.color, gradient: true, title: 'Text colour', onChange: function (v, key) { if (typeof v === 'string') c.patch(ids, { color: v, fill: null }, key); else if (v && v.colors) c.patch(ids, { fill: { type: v.type, colors: v.colors, angle: v.angle || 0 }, color: v.colors[0] }, key); } }); }));
        body.appendChild(s6);
        body.appendChild(sp6);
      } else if (l.type === 'image') {
        /* Two calm groups: Edit (three equal tiles, icon over a one-word label) and Photo (a 2 x 2 list of rows, icon
           then label). Short labels never wrap; the full name is the tooltip and the accessible name. */
        var empty = !l.src;   /* a frame slot with a photo in it is not empty */
        var groups = [
          ['Edit', 'sx-acts-tiles', [['adjust', 'Adjust', 'Adjust light and colour', function () { c.openPanel('adjust'); }], ['filters', 'Filters', 'Filters', function () { c.openPanel('filters'); }], ['crop', 'Crop', 'Crop', function () { c.startCrop(l.id); }]]],
          ['Photo', 'sx-acts-rows', [['replace', empty ? 'Add photo' : 'Replace', empty ? 'Add a photo' : 'Replace photo', function () { if (c.openReplace) c.openReplace(); else c.pickFiles('replace'); }],
            ['background', 'Background', 'Set as page background', function () { c.setAsBackground(); }],
            ['wand', 'Remove BG', 'Remove background', function () { c.openPanel('background', { section: 'remove' }); }],
            ['reset', 'Reset', 'Reset photo edits', function () { c.resetLayer(c.L(l.id)); }]]]
        ];
        groups.forEach(function (g) {
          var box = c.h('<div class="sx-acts" role="group" aria-label="' + g[0] + '"><p class="sx-acts-h">' + g[0] + '</p><div class="sx-quick ' + g[1] + '"></div></div>');
          var q = box.querySelector('.sx-quick');
          g[2].forEach(function (x) {
            var b = c.h('<button type="button" class="sx-quick-btn" data-le-help="edit.' + x[0] + '" title="' + c.esc(x[2]) + '" aria-label="' + c.esc(x[2]) + '">' + c.ic(x[0]) + '<span>' + x[1] + '</span></button>');
            b.onclick = x[3];
            q.appendChild(b);
          });
          body.appendChild(box);
        });
        imageEffects(c, body, ids, l);
      } else {
        body.appendChild(note(c, 'Groups move and scale together. Ungroup to edit items one by one.'));
        body.appendChild(btn(c, 'Ungroup', 'ungroup', 'btn btn-ghost sx-block', function () { c.scene.ungroup(l.id); }));
      }
    }
  };

  /* ---------- Background ---------- */
  P.background = { title: 'Background', eyebrow: 'Page color, gradient, photo' };   /* le-studio-color.js, le-studio-background.js */
  function removeBg(c, body, o) {
    var img = c.targetImage();
    var s = c.ui.section('Remove flat background');
    var sb = s.querySelector('.sx-sec-body');
    if (o && o.section === 'remove') setTimeout(function () { s.scrollIntoView({ block: 'start', behavior: c.reduced() ? 'auto' : 'smooth' }); }, 60);
    if (!img) { sb.appendChild(note(c, 'Select a photo to clear a plain studio or sky background.')); body.appendChild(s); return; }
    var rb = img.removeBg;
    sb.appendChild(c.ui.toggle('Remove a colour', !!rb, function (on) {
      c.patch(img.id, { removeBg: on ? { color: guessBg(c, img) || '#ffffff', tolerance: 28 } : null });
      c.renderPanel(true);
    }, 'Works best on plain backgrounds.'));
    if (rb) {
      var row = c.h('<div class="sx-row"></div>');
      row.appendChild(c.ui.swatchBtn(rb.color, 'Colour to remove', function (b) { c.colorPop(b, { value: rb.color, title: 'Colour to remove', onChange: function (v, key) { var cur = c.L(img.id); c.patch(img.id, { removeBg: Object.assign({}, cur.removeBg, { color: v }) }, key); } }); }));
      row.appendChild(btn(c, 'Pick from photo', 'pipette', 'btn btn-ghost btn-sm', function () {
        /* Back to the panel this was opened from (Edit photo's Plain colour page, or Background) once the colour is picked. */
        var from = c.S.panel, fromOpts = Object.assign({}, c.S.panelOpts || {});
        if (c.isPhone()) c.closePanel();
        c.startPick(function (hex) { var cur = c.L(img.id); c.patch(img.id, { removeBg: Object.assign({}, cur.removeBg, { color: hex }) }); if (c.S.panel === from) c.renderPanel(true); else c.openPanel(from || 'background', from ? fromOpts : { section: 'remove' }); }, 'Tap the background colour to remove');
      }));
      sb.appendChild(row);
      sb.appendChild(c.ui.slider({ label: 'Tolerance', min: 0, max: 100, value: rb.tolerance == null ? 28 : rb.tolerance, reset: 28, onInput: function (v, key) { var cur = c.L(img.id); c.patch(img.id, { removeBg: Object.assign({}, cur.removeBg, { tolerance: v }) }, key); } }));
    }
    /* The AI remover is its own panel (le-studio-cutout.js); this used to say it was not available, which was never true. */
    sb.appendChild(btn(c, 'Remove any background with AI', 'wand', 'btn btn-ghost btn-sm sx-block', function () { c.openPanel('cutout'); }));
    sb.appendChild(note(c, 'For people, products and busy scenes. Runs on this device; the first use downloads about 6 MB once.', 'is-muted'));
    body.appendChild(s);
  }
  function guessBg(c, img) {
    var m = c.mem[img.src];
    if (!m) return null;
    var t = LE.fit(m.canvas, 64);
    var d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data;
    var pts = [[0, 0], [t.width - 1, 0], [0, t.height - 1], [t.width - 1, t.height - 1]];
    var r = 0, g = 0, b = 0;
    pts.forEach(function (p) { var i = (p[1] * t.width + p[0]) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; });
    return '#' + [r / 4, g / 4, b / 4].map(function (n) { return ('0' + Math.round(n).toString(16)).slice(-2); }).join('');
  }

  /* ---------- Layers / Position ---------- */
  P.layers = { title: 'Position', eyebrow: 'Arrange & layers' };   /* le-studio-panels-more.js */

  /* ---------- Recipes ---------- */
  P.recipes = { title: 'Recipes', eyebrow: 'Reusable looks (.jerecipe)' };   /* le-studio-recipes.js */

  /* ---------- Projects ---------- */
  P.projects = { title: 'Your designs', eyebrow: 'Saved on this device' };   /* le-studio-panels-more.js */

  /* ---------- History (versions) ---------- */
  P.history = { title: 'Version history', eyebrow: 'Autosaves & checkpoints' };   /* le-studio-panels-more.js */

  /* ---------- Export ---------- */
  P.export = { title: 'Download', eyebrow: 'Share your design' };   /* le-studio-export.js */

  /* ---------- Settings ---------- */
  P.settings = { title: 'Performance', eyebrow: 'Speed, quality & storage' };   /* le-studio-panels-more.js */

  /* ---------- Apps ---------- */
  var APPS = P._apps = [
    ['collage', 'Collage', 'grid', 'Layouts, spacing & styles'], ['watermark', 'Watermark', 'stamp', 'Text or logo, tiled'], ['meme', 'Meme', 'meme', 'Top & bottom captions'],
    ['palette', 'Palette', 'palette', 'Extract brand colors'], ['metadata', 'Metadata', 'metadata', 'EXIF & location'], ['compare', 'Before / after', 'compare', 'Side-by-side image'],
    ['batch', 'Batch', 'batch', 'Apply a look to many'], ['upscale', 'Upscale', 'upscale', 'Bigger exports'], ['erase', 'Remove objects', 'eraser', 'Take things out of a photo'], ['enhance', 'Enhance photo', 'wand', 'Clearer, brighter, sharper'], ['contact', 'Contact sheet', 'sheet', 'All uploads on one page'],
    ['make', 'Make', 'wand', 'A form in, a finished design out']
  ];
  var APPS_TOP = P._appsTop = { make: 1, collage: 1, thumbnail: 1, chart: 1, watermark: 1, batch: 1 };
  P.apps = {
    title: function (c, o) { var a = APPS.filter(function (x) { return x[0] === o.app; })[0]; return a ? a[1] : 'Apps'; }, eyebrow: 'Extra tools',
    render: function (c, body, o) {
      if (!o.app) {
        /* The apps most people reach for stay in view; the rest wait under "More apps". */
        var g = grid('sx-grid-2 sx-apps');
        var more = fold(c, 'More apps', 'apps.more');
        var g2 = grid('sx-grid-2 sx-apps');
        more.querySelector('.sx-sec-body').appendChild(g2);
        APPS.forEach(function (a) {
          var b = c.h('<button type="button" class="sx-app" data-le-help="apps.' + a[0] + '"><span class="ic ic-' + ['violet', 'rose', 'sapphire', 'jade', 'copper', 'gold'][APPS.indexOf(a) % 6] + '">' + c.ic(a[2]) + '</span><b>' + a[1] + '</b><small>' + a[3] + '</small></button>');
          b.onclick = function () { c.openPanel('apps', { app: a[0], back: 'apps' }); };
          (APPS_TOP[a[0]] ? g : g2).appendChild(b);
        });
        body.appendChild(g);
        if (g2.children.length) body.appendChild(more);
        return;
      }
      if (!o.back) c.S.panelOpts.back = 'apps';
      var fn = APP_RENDER[o.app] || (P._appRender || {})[o.app];
      if (fn) fn(c, body, o);
    }
  };
  var APP_RENDER = {
    collage: function (c, body, o) {
      if (window.LEStudioCollage && LEStudioCollage.renderApp) { LEStudioCollage.renderApp(c, body, o); return; }
      body.appendChild(note(c, 'Collage could not load. Reload the studio.'));
    }
  };   /* the other small apps register on P._appRender from le-studio-panels-more.js */
  function copy(c, text) {
    var p = window.IT && IT.copy ? IT.copy(text) : navigator.clipboard.writeText(text);
    Promise.resolve(p).then(function () { c.toast('Copied'); }).catch(function () { c.toast('Copy failed'); });
  }
  P._u = {
    tabs: tabs, searchBox: searchBox, grid: grid, btn: btn, note: note, needProject: needProject, svgUrl: svgUrl, draggable: draggable,
    sec: sec, tile: tile, lazyGrid: lazyGrid, loading: loading, removeBg: removeBg, guessBg: guessBg, shapeThumb: shapeThumb, framePieces: framePieces, k: k, copy: copy,
    sizeArt: sizeArt, when: when, projectCard: projectCard, noImage: noImage, autoEnhance: auto   /* autoEnhance: AI tools › Fix light and colour */
  };
})();
