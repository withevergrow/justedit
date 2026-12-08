/* JustEdit studio: Elements › Campaign kit (module "campaignkit", loaded when the tile is opened or searched).
   Two kinds of item, both from le-campaign-parts.js (original art, CC0, docs/licenses/campaign-kit.md):
   - components: review cards, chat bubbles, social stickers (question box, emoji slider, link, search bar, @mention),
     badges with ring text, sale bursts and receipts, added as a group of real layers: the words are text, avatars are
     empty photo slots (drop or replace a photo into them), the colours are shapes you can recolour;
   - stickers: badges, sparkles, swooshes, scribbles, hearts, hands and labels, added as one graphic each.
   Its own entry in LE.elementsCategories joins the small one le-studio-lazy.js registers (same id, fields combine). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE) return;
  var K = LE.campaignParts;
  var GROUPS = [['all', 'All'], ['reviews', 'Reviews & chat'], ['social', 'Social stickers'], ['badges', 'Badges'], ['doodles', 'Doodles'], ['labels', 'Labels']];

  function loadParts() {
    if (K) return Promise.resolve(K);
    var src = new URL('le-campaign-parts.js', (document.currentScript && document.currentScript.src) || location.href).href;
    return (LE.lazy ? LE.lazy(src) : Promise.reject(new Error('no loader'))).then(function () { K = LE.campaignParts; return K; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function svgUrl(markup) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup); }

  /* A small SVG picture of a component's layers, for its tile. */
  function previewOf(layers) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    layers.forEach(function (l) { minX = Math.min(minX, l.x); minY = Math.min(minY, l.y); maxX = Math.max(maxX, l.x + l.w); maxY = Math.max(maxY, l.y + l.h); });
    var pad = 16, w = maxX - minX + pad * 2, h = maxY - minY + pad * 2;
    var body = layers.map(function (l) {
      var x = l.x - minX + pad, y = l.y - minY + pad;
      var tr = l.rotation ? ' transform="rotate(' + l.rotation + ' ' + (x + l.w / 2) + ' ' + (y + l.h / 2) + ')"' : '';
      if (l.type === 'shape') {
        var f = l.fill || {}, col = f.type === 'solid' ? f.color : (f.colors || ['#ddd'])[0];
        return '<rect x="' + x + '" y="' + y + '" width="' + l.w + '" height="' + l.h + '" rx="' + ((l.params && l.params.radius) || 0) + '" fill="' + esc(col) + '"' + (l.shadow ? ' stroke="rgba(0,0,0,.08)" stroke-width="2"' : '') + tr + '/>';
      }
      if (l.type === 'svg') return '<g' + tr + '><svg x="' + x + '" y="' + y + '" width="' + l.w + '" height="' + l.h + '"' + l.svg.slice(4) + '</g>';
      if (l.type === 'image') return '<ellipse cx="' + (x + l.w / 2) + '" cy="' + (y + l.h / 2) + '" rx="' + l.w / 2 + '" ry="' + l.h / 2 + '" fill="#D4D4D8"' + tr + '/>';
      if (l.type === 'text') {
        if (l.tfx && l.tfx.ring) return '';
        var lines = String(l.text).split('\n'), s = l.size, ax = l.align === 'center' ? x + l.w / 2 : x;
        var col2 = l.fill && l.fill.colors ? l.fill.colors[1] : l.color;
        return lines.map(function (t, i) { return '<text x="' + ax + '" y="' + (y + s * 1.05 + i * s * (l.lineHeight || 1.2)) + '" font-family="Inter, Arial, sans-serif" font-weight="' + l.weight + '" font-size="' + s + '" fill="' + esc(col2) + '"' + (l.align === 'center' ? ' text-anchor="middle"' : '') + tr + '>' + esc(l.uppercase ? t.toUpperCase() : t).slice(0, 40) + '</text>'; }).join('');
      }
      return '';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + Math.round(w) + ' ' + Math.round(h) + '">' + body + '</svg>';
  }

  /* ---------- Adding ---------- */
  function pageBox(c) { var d = c.doc(); return { W: d.width, H: d.height }; }
  function addPart(c, p) {
    c = c || window.LEStudio;
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    var b = pageBox(c), w = Math.round(Math.min(b.W, b.H) * (p.kind === 'badge' || p.kind === 'burst' ? 0.34 : p.kind === 'receipt' ? 0.3 : 0.5));
    var probe = K.part(p.kind, Object.assign({}, p.opts, { w: w, x: 0, y: 0 }));
    var minY = Math.min.apply(null, probe.map(function (l) { return l.y; })), maxY = Math.max.apply(null, probe.map(function (l) { return l.y + l.h; }));
    var x = (b.W - w) / 2, y = (b.H - (maxY - minY)) / 2 - minY;
    var layers = K.part(p.kind, Object.assign({}, p.opts, { w: w, x: x, y: y }));
    var ids = [], gid = null;
    c.batch(function () {
      layers.forEach(function (l, i) {
        var s = JSON.parse(JSON.stringify(l));
        delete s.id; delete s.fit;
        if (s.slot === true) s.slot = { id: 'avatar-' + (i + 1), label: s.name || 'Photo', photo: '' };   /* the scene's form of a photo slot */
        ids.push(c.scene.add(s));
      });
      gid = ids.length > 1 && c.scene.group ? c.scene.group(ids) : null;
      if (gid) c.patch(gid, { name: p.name });
      c.scene.select(gid ? [gid] : ids);
    });
    try { var list = JSON.parse(localStorage.getItem('le-studio-recent-el') || '[]').filter(function (x) { return !(x.kind === 'svg' && x.id === 'campaign-part:' + p.id); }); list.unshift({ kind: 'svg', id: 'campaign-part:' + p.id }); localStorage.setItem('le-studio-recent-el', JSON.stringify(list.slice(0, 20))); } catch (e) { /* private mode */ }
    c.toast(p.name + ' added. Double-click a word to change it' + (layers.some(function (l) { return l.type === 'image'; }) ? '; drop a photo on the avatar.' : '.'));
    return gid || ids[0];
  }
  function addSticker(c, s) {
    c = c || window.LEStudio;
    return c.addSvg('campaign:' + s.id, null, { markup: K.svg(s.id), name: s.name, size: 300 });
  }

  /* ---------- Items ---------- */
  function partItems() { return K.parts.map(function (p) { return { kind: 'part', id: 'campaign-part:' + p.id, name: p.name, group: p.group, tags: p.tags, p: p, thumb: svgUrl(previewOf(K.part(p.kind, Object.assign({}, p.opts, { x: 0, y: 0 })))) }; }); }
  function stickerItems() { return K.stickers.map(function (s) { return { kind: 'sticker', id: 'campaign:' + s.id, name: s.name, group: s.group, tags: s.tags, s: s, thumb: svgUrl(K.svg(s.id)) }; }); }
  function all() { return partItems().concat(stickerItems()); }
  function matches(it, q, g) {
    if (g && g !== 'all' && it.group !== g) return false;
    if (!q) return true;
    var hay = (it.name + ' ' + it.tags + ' ' + it.group).toLowerCase();
    return String(q).toLowerCase().split(/\s+/).every(function (w) { return !w || hay.indexOf(w) >= 0; });
  }
  function insert(c, it) { return it.kind === 'part' ? addPart(c, it.p) : addSticker(c, it.s); }

  function open(c, host, opts) {
    opts = opts || {};
    c = c || window.LEStudio;
    var list = all().filter(function (it) { return matches(it, opts.q, opts.filter); });
    if (!list.length) {
      var none = document.createElement('p');
      none.className = 'sx-note';
      none.textContent = 'Nothing in the Campaign kit matches “' + (opts.q || '') + '”.';
      host.appendChild(none);
      return;
    }
    var comps = list.filter(function (x) { return x.kind === 'part'; }), stks = list.filter(function (x) { return x.kind === 'sticker'; });
    var pk = LE.pk;
    if (comps.length) {
      var s1 = pk.section(host, { title: 'Editable components', count: comps.length });
      var g1 = pk.grid(s1, comps.map(function (it) { return { id: it.id, label: it.name, src: it.thumb, help: 'campaign.part', onClick: function () { insert(c, it); } }; }), { cols: 2, contain: true, names: true });
      g1.classList.add('sxcp-grid', 'is-parts');
    }
    if (stks.length) {
      var s2 = pk.section(host, { title: 'Stickers', count: stks.length });
      var g2 = pk.grid(s2, stks.map(function (it) { return { id: it.id, label: it.name, src: it.thumb, help: 'campaign.sticker', onClick: function () { insert(c, it); } }; }), { cols: 3, contain: true });
      g2.classList.add('sxcp-grid');
    }
  }
  function search(q, limit) {
    return loadParts().then(function () {
      return all().filter(function (it) { return matches(it, q); }).slice(0, limit || 24).map(function (it) { return { id: it.id, name: it.name, thumb: it.thumb, insert: function (c) { return insert(c, it); } }; });
    });
  }
  function byAsset(a) {
    a = String(a || '');
    var m = /^campaign(-part)?:([\w-]+)$/.exec(a);
    if (!m) return null;
    return m[1] ? partItems().filter(function (x) { return x.p.id === m[2]; })[0] : stickerItems().filter(function (x) { return x.s.id === m[2]; })[0];
  }

  var entry = {
    id: 'campaign', title: 'Campaign kit', filters: GROUPS, count: (K ? K.parts.length + K.stickers.length : null),
    open: function (c, host, opts) { if (!host) { (c || window.LEStudio).openPanel('elements', { tab: 'campaign' }); return; } return loadParts().then(function () { open(c, host, opts); }); },
    search: search,
    preview: function (n) { return search('', 24).then(function (l) { return [l[0], l[3], l[11], l[16]].filter(Boolean).slice(0, n || 4); }); },
    owns: function (a) { return /^campaign(-part)?:/.test(String(a || '')); },
    thumb: function (a) { return loadParts().then(function () { var it = byAsset(a); return it ? it.thumb : ''; }); },
    insert: function (c, a) { return loadParts().then(function () { var it = byAsset(a); return it ? insert(c, it) : null; }); }
  };
  (LE.elementsCategories = LE.elementsCategories || []).push(entry);
  window.LEStudioCampaign = { open: open, search: search, addPart: function (id, c) { var p = K.parts.filter(function (x) { return x.id === id; })[0]; return p ? addPart(c, p) : null; }, addSticker: function (id, c) { var s = K.stickers.filter(function (x) { return x.id === id; })[0]; return s ? addSticker(c, s) : null; }, previewOf: previewOf };
})();
