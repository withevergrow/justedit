/* JustEdit studio: the "Christmas & winter" collection in Elements. A seasonal shelf at the top of Elements from
   15 November to 6 January (by the device's date), the full collection grouped by art style (Elements, tab "xmas"),
   results in Elements search, ready-made holiday patterns for the page background, and recolouring by colour role
   (Colours on the toolbar, the Edit panel, palettes, the brand kit).
   Data: assets/data/xmas/ (built by scripts/build-xmas.js), fetched on demand: index.json (names, tags, styles,
   palettes, patterns), top.json (the shelf and each style's first row), <style>.json (every picture of one style).
   An element is an ordinary svg layer { assetId: "xmas:<id>", svg }: the markup carries data-role on every painted
   node next to its real colour, so Replace all and the brand checks see plain colours and the open format keeps it. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function COL() { return window.LEStudioColor; }
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var BASE = 'assets/data/xmas/';
  var RECENT = 'le-xmas-recent', HIDE = 'le-xmas-shelf';

  /* ---------- season ---------- */
  function inSeason(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return (m === 11 && day >= 15) || m === 12 || (m === 1 && day <= 6);
  }
  /* The season a date belongs to, named by the year it starts in (so "hide" lasts one season). */
  function seasonKey(d) { d = d || new Date(); return String(d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear()); }
  function shelfHidden() { return lsGet(HIDE, '') === seasonKey(); }

  /* ---------- data ---------- */
  var IX = null, ixJob = null, SVG = {}, jobs = {}, byId = {};
  function getJson(name) {
    var href = root() + BASE + name + '.json';
    return fetch(href).then(function (r) { if (!r.ok) throw new Error('Holiday elements did not download (' + r.status + ')'); return r.json(); });
  }
  function index() {
    if (IX) return Promise.resolve(IX);
    if (!ixJob) {
      ixJob = getJson('index').then(function (j) {
        var items = (j.items || []).map(function (a) { return { id: a[0], style: a[1], name: a[2], cat: a[3], tags: a[4], w: a[5], h: a[6], top: a[7] || 0 }; });
        items.forEach(function (it) { byId[it.id] = it; });
        IX = { styles: j.styles || [], palettes: j.palettes || {}, shelf: j.shelf || [], items: items, patterns: j.patterns || [], count: items.length };
        return IX;
      });
      ixJob.catch(function () { ixJob = null; });
    }
    return ixJob;
  }
  function file(name) {
    if (!jobs[name]) {
      jobs[name] = getJson(name).then(function (j) { Object.keys(j.svg || {}).forEach(function (id) { SVG[id] = j.svg[id]; }); });
      jobs[name].catch(function () { delete jobs[name]; });
    }
    return jobs[name];
  }
  /* The pictures for these ids: the small top file when it has them all, else each style's file. */
  function need(ids) {
    return index().then(function () {
      var miss = ids.filter(function (id) { return !SVG[id]; });
      if (!miss.length) return;
      var topOnly = miss.every(function (id) { var it = byId[id]; return it && (it.top || IX.shelf.indexOf(id) >= 0); });
      if (topOnly && !jobs.top) return file('top').then(function () { return need(ids); });
      var styles = {};
      miss.forEach(function (id) { if (byId[id]) styles[byId[id].style] = 1; });
      return Promise.all(Object.keys(styles).map(file));
    });
  }
  var urls = {};
  function url(id) {
    if (urls[id]) return urls[id];
    if (!SVG[id]) return '';
    return (urls[id] = URL.createObjectURL(new Blob([SVG[id]], { type: 'image/svg+xml' })));
  }
  function styleOf(id) { return IX && IX.styles.filter(function (s) { return s.id === id; })[0]; }

  /* ---------- recently used (most used first) ---------- */
  function recent() { var r = lsGet(RECENT, {}); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; }
  function remember(id) {
    var r = recent();
    var e = r[id] || { n: 0, t: 0 };
    r[id] = { n: e.n + 1, t: Date.now() };
    var keys = Object.keys(r).sort(function (a, b) { return r[b].t - r[a].t; }).slice(0, 40);
    var out = {};
    keys.forEach(function (k) { out[k] = r[k]; });
    lsSet(RECENT, out);
  }
  function mostUsed(limit) {
    var r = recent();
    return Object.keys(r).filter(function (id) { return byId[id]; }).sort(function (a, b) { return (r[b].n - r[a].n) || (r[b].t - r[a].t); }).slice(0, limit || 6);
  }

  /* ---------- inserting ---------- */
  function insert(c, id, at) {
    return need([id]).then(function () {
      var it = byId[id];
      if (!it || !SVG[id]) { c.toast('That holiday element is not available offline yet.'); return null; }
      var lid = c.addSvg('xmas:' + id, at || null, { markup: SVG[id], name: it.name, noRecent: true });
      if (lid) remember(id);
      return lid;
    }, function () { c.toast('Holiday elements need a connection the first time.'); return null; });
  }
  function patternSpec(p) {
    var spec = clone(p.spec);
    spec.motifs = (spec.motifs || []).map(function (id) { return { ref: 'xmas:' + id, mono: false, svg: SVG[id] || '' }; }).filter(function (m) { return m.svg; });
    return LE.Scene && LE.Scene.motifOf ? LE.Scene.motifOf(spec) : null;
  }
  function applyPattern(c, p) {
    if (!c.S.project && c.newDesign) c.newDesign(1080, 1080, 'Untitled design');
    return need(p.spec.motifs).then(function () {
      var s = patternSpec(p);
      if (!s || !c.scene) return;
      c.scene.setBackground({ type: 'color', color: s.bg, spec: s });
      if (c.renderToolbar) c.renderToolbar();
      c.toast(p.name + ' is now the page background');
    }, function () { c.toast('Holiday patterns need a connection the first time.'); });
  }

  /* ---------- tiles ---------- */
  function tileFor(c, it) {
    var st = styleOf(it.style);
    var b = c.h('<button type="button" class="sx-tile xm-tile is-' + it.style + (st && st.tile ? ' is-' + st.tile : '') + '" data-xmas="' + c.esc(it.id) + '" data-le-help="el.xmas.' + c.esc(it.style) + '" aria-label="' + c.esc(it.name) + '" title="' + c.esc(it.name + ' · ' + (st ? st.name : it.style)) + '"><img alt="" decoding="async"></button>');
    b.onclick = function () { insert(c, it.id); };
    if (U().draggable) U().draggable(b, { kind: 'xmas', id: it.id });
    var img = b.querySelector('img');
    var show = function () { var u = url(it.id); if (u) img.src = u; };
    if (SVG[it.id]) show(); else need([it.id]).then(show, function () { b.classList.add('is-off'); });
    return b;
  }
  function grid(c, list, cls) {
    var g = c.h('<div class="sx-grid ' + (cls || 'sx-grid-3') + ' xm-grid"></div>');
    list.forEach(function (it) { if (it) g.appendChild(tileFor(c, it)); });
    return g;
  }
  var thumbs = {};
  function patternTile(c, p) {
    var b = c.h('<button type="button" class="xm-pat" data-xmas-pattern="' + c.esc(p.id) + '" data-le-help="el.xmas.patterns" aria-label="' + c.esc('Use the ' + p.name + ' pattern as the page background') + '"><i></i><small>' + c.esc(p.name) + '</small></button>');
    b.onclick = function () { applyPattern(c, p); };
    var art = b.querySelector('i');
    if (thumbs[p.id]) { art.style.backgroundImage = 'url("' + thumbs[p.id] + '")'; return b; }
    art.style.backgroundColor = p.spec.bg;
    need(p.spec.motifs).then(function () {
      if (!LE.motifBoot) return null;
      return LE.motifBoot.load(c.scene).then(function (M) {
        var s = patternSpec(p);
        if (!s || !M || !M.preview) return null;
        s.size = Math.min(0.42, Math.max(0.16, s.size * 3.2));
        return M.preview(s, 220, 140, { dpr: Math.min(2, window.devicePixelRatio || 1) });
      });
    }).then(function (cv) {
      if (!cv) return;
      try { thumbs[p.id] = cv.toDataURL('image/png'); cv.width = cv.height = 0; } catch (e) { return; }
      art.style.backgroundImage = 'url("' + thumbs[p.id] + '")';
    }).catch(function () {});
    return b;
  }
  function styleChips(c, active, onPick, withPatterns) {
    var row = c.h('<div class="sx-chips is-scroll xm-chips" role="group" aria-label="Holiday styles"></div>');
    var list = [['', 'All styles']].concat(IX.styles.map(function (s) { return [s.id, s.name]; }));
    if (withPatterns) list.push(['patterns', 'Patterns']);
    list.forEach(function (s) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (s[0] === active) + '" data-le-help="' + (s[0] ? 'el.xmas.' + s[0] : 'el.xmas') + '">' + c.esc(s[1]) + '</button>');
      b.onclick = function () { onPick(s[0]); };
      row.appendChild(b);
    });
    return row;
  }
  function itemsOf(style) { return IX.items.filter(function (it) { return it.style === style; }); }

  /* ---------- the seasonal shelf (Elements, All tab) ---------- */
  function shelf(c, host) {
    var box = c.h('<section class="xm-shelf" aria-label="Christmas and winter collection" data-le-help="el.xmas"><div class="xm-head"><div class="xm-title"><span class="sx-eyebrow">' + c.ic('sparkle') + 'Seasonal collection</span><h3>Christmas &amp; winter</h3><small class="xm-n"></small></div><div class="xm-acts"><button type="button" class="sx-link xm-all">See all</button><button type="button" class="sx-iconbtn xm-hide" aria-label="Hide the seasonal shelf until next season" title="Hide until next season" data-le-help="el.xmas.hide" data-le-help-at="none">' + c.ic('x') + '<span>Hide</span></button></div></div><div class="xm-body"><span class="skel skel-cards"></span></div></section>');
    host.insertBefore(box, host.firstChild);
    toTop(host, box);
    box.querySelector('.xm-all').onclick = function () { c.openPanel('elements', { tab: 'xmas' }); };
    box.querySelector('.xm-hide').onclick = function () { lsSet(HIDE, seasonKey()); c.toast('Hidden until next season. Christmas & winter stays in Elements.'); c.renderPanel(true); };
    index().then(function () {
      var body = box.querySelector('.xm-body');
      body.innerHTML = '';
      box.querySelector('.xm-n').textContent = IX.count + ' original elements in ' + IX.styles.length + ' styles, and ' + IX.patterns.length + ' patterns';
      body.appendChild(styleChips(c, null, function (st) { c.openPanel('elements', { tab: 'xmas', xstyle: st }); }, true));
      var ids = mostUsed(6);
      IX.shelf.forEach(function (id) { if (ids.length < 6 && ids.indexOf(id) < 0) ids.push(id); });
      body.appendChild(grid(c, ids.map(function (id) { return byId[id]; })));
    }).catch(function () { box.querySelector('.xm-body').innerHTML = '<p class="sx-note">The holiday collection did not download. Check your connection and open Elements again.</p>'; });
  }
  /* Out of season (or hidden): one quiet entry at the end of the All tab. */
  function entry(c, host) {
    var b = c.h('<button type="button" class="xm-entry" data-le-help="el.xmas"><span class="xm-entry-art" aria-hidden="true">' + c.ic('sparkle') + '</span><span><b>Christmas &amp; winter</b><small>Holiday elements in six styles, and patterns</small></span>' + c.ic('right') + '</button>');
    b.onclick = function () { c.openPanel('elements', { tab: 'xmas' }); };
    host.appendChild(b);
  }

  /* ---------- the collection (Elements, tab "xmas") ---------- */
  function collection(c, host) {
    var po = c.S.panelOpts;
    var st = po.xstyle || '';
    var wrap = c.h('<div class="xm-col"><div class="xm-col-head"><button type="button" class="sx-link xm-back">' + c.ic('back') + 'All elements</button><h3>Christmas &amp; winter</h3><p class="xm-blurb"></p></div><div class="xm-col-body"><span class="skel skel-cards"></span></div></div>');
    host.appendChild(wrap);
    wrap.querySelector('.xm-back').onclick = function () { c.openPanel('elements', { tab: 'all' }); };
    index().then(function () {
      var body = wrap.querySelector('.xm-col-body');
      body.innerHTML = '';
      body.appendChild(styleChips(c, st, function (s) { po.xstyle = s; c.renderPanel(true); }, true));
      var blurb = wrap.querySelector('.xm-blurb');
      if (st === 'patterns') {
        blurb.textContent = 'Seamless holiday patterns made from the elements. Tap one to fill the page background; edit it later in Background, Patterns.';
        var pg = c.h('<div class="sx-grid sx-grid-2 xm-pats"></div>');
        IX.patterns.forEach(function (p) { pg.appendChild(patternTile(c, p)); });
        body.appendChild(pg);
        return;
      }
      if (st) {
        var s = styleOf(st);
        blurb.textContent = s ? s.blurb : '';
        /* One style is 15-25 pictures: every group in view, each as its pictures (no folds of text standing in for art). */
        var cats = [];
        itemsOf(st).forEach(function (it) { if (cats.indexOf(it.cat) < 0) cats.push(it.cat); });
        var top = itemsOf(st).filter(function (it) { return it.top; });
        section(c, body, 'Most used', grid(c, top), 'el.xmas.' + st);
        cats.forEach(function (cat) {
          var list = itemsOf(st).filter(function (it) { return it.cat === cat && !it.top; });
          if (list.length) section(c, body, cat, grid(c, list));
        });
        return;
      }
      blurb.textContent = IX.count + ' original elements in ' + IX.styles.length + ' art styles. Keep one style across a design; every piece takes your colours.';
      var mine = mostUsed(6);
      if (mine.length) section(c, body, 'Your most used', grid(c, mine.map(function (id) { return byId[id]; })), 'el.xmas');
      IX.styles.forEach(function (s) {
        var all = itemsOf(s.id);
        var first = all.filter(function (it) { return it.top; }).slice(0, 6);
        var rest = all.filter(function (it) { return first.indexOf(it) < 0; });
        var sec = section(c, body, s.name, grid(c, first), 'el.xmas.' + s.id, function () { po.xstyle = s.id; c.renderPanel(true); });
        sec.appendChild(c.h('<p class="xm-sblurb">' + c.esc(s.blurb) + '</p>'));
        sec.appendChild(sec.querySelector('.xm-grid'));
        /* The card's count says how many; its strip shows the first pictures, never their names; the style's line is
           already above, so the card has none of its own. */
        if (rest.length) {
          var more = foldOf(c, sec, 'More ' + s.name.toLowerCase(), 'xmas-' + s.id, function (b) { b.appendChild(grid(c, rest)); });
          more.setAttribute('data-le-fold-desc', '');
          more.leFoldPreview = (function (list) {
            return function (max) { var ids = list.slice(0, max).map(function (it) { return it.id; }); return need(ids).then(function () { return ids.map(url).filter(Boolean); }); };
          })(rest);
        }
      });
      var ps = section(c, body, 'Patterns', null, 'el.xmas.patterns', function () { po.xstyle = 'patterns'; c.renderPanel(true); });
      var pg2 = c.h('<div class="sx-grid sx-grid-2 xm-pats"></div>');
      IX.patterns.slice(0, 4).forEach(function (p) { pg2.appendChild(patternTile(c, p)); });
      ps.appendChild(pg2);
    }).catch(function () { wrap.querySelector('.xm-col-body').innerHTML = '<p class="sx-note">The holiday collection did not download. Check your connection and try again.</p>'; });
  }
  function section(c, host, title, content, help, seeAll) {
    var s = c.ui.section(title, seeAll ? '<button type="button" class="sx-link">See all</button>' : '');
    s.classList.add('xm-sec');
    if (help) s.setAttribute('data-le-help', help);
    if (seeAll) s.querySelector('.sx-link').onclick = seeAll;
    var b = s.querySelector('.sx-sec-body');
    if (content) b.appendChild(content);
    host.appendChild(s);
    return b;
  }
  /* A fold (contract 2): drawn the first time it opens. */
  function foldOf(c, host, title, id, fill, help) {
    var f = P._fold ? P._fold(c, title, id, { help: help }) : c.h('<details class="le-fold sx-sec" data-le-fold="' + c.esc(id) + '"><summary><span class="le-fold-t">' + c.esc(title) + '</span></summary><div class="sx-sec-body"></div></details>');
    f.classList.add('xm-fold');
    host.appendChild(f);
    var done = false;
    var go = function () { if (done || !f.open) return; done = true; fill(f.querySelector('.sx-sec-body')); };
    f.addEventListener('toggle', go);
    go();
    return f;
  }

  /* ---------- search (Elements search box) ---------- */
  function search(c, host, q) {
    index().then(function () {
      var toks = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length > 1; });
      if (!toks.length) return;
      var scored = [];
      IX.items.forEach(function (it) {
        var hay = (it.name + ' ' + it.tags + ' ' + it.cat).toLowerCase(), n = 0, all = true;
        toks.forEach(function (t) { var hit = hay.indexOf(t) >= 0; if (hit) n += (it.name.toLowerCase().indexOf(t) >= 0 ? 3 : 1) + (new RegExp('\\b' + t + '\\b').test(hay) ? 1 : 0); else all = false; });
        if (all && n) scored.push([n + (it.top ? 0.5 : 0), it]);
      });
      if (!scored.length || !host.isConnected) return;
      scored.sort(function (a, b) { return b[0] - a[0]; });
      var s = c.ui.section('Christmas & winter', '<button type="button" class="sx-link">See all</button>');
      s.classList.add('xm-sec', 'xm-found');
      s.setAttribute('data-le-help', 'el.xmas');
      s.querySelector('.sx-link').onclick = function () { c.openPanel('elements', { tab: 'xmas' }); };
      s.querySelector('.sx-sec-body').appendChild(grid(c, scored.slice(0, 24).map(function (x) { return x[1]; })));
      [].slice.call(host.children).forEach(function (n) { if (n.classList && n.classList.contains('sx-note') && /Nothing found/.test(n.textContent)) n.remove(); });
      host.insertBefore(s, host.firstChild);
    }).catch(function () {});
  }

  /* The shelf and the collection sit at the very top of the panel, under the search bar: moved there once the panel
     has finished drawing (other modules add their entries under the bar while it draws). */
  function toTop(host, node) {
    setTimeout(function () {
      var body = host.parentNode, bar = body && body.querySelector('.sx-sticky');
      if (!node.isConnected || !bar || bar.parentNode !== body || bar.nextSibling === node) return;
      body.insertBefore(node, bar.nextSibling);
    }, 0);
  }
  /* The Elements panel's hook (le-studio-panels.js draw): shelf, collection, search. */
  P._elHook = function (c, host, tab, q) {
    var body = host.parentNode;
    if (body) [].slice.call(body.children).forEach(function (n) { if (n.classList.contains('xm-shelf')) n.remove(); });
    if (q) { search(c, host, q); return; }
    if (tab === 'xmas') { collection(c, host); toTop(host, host); return; }
    if (tab !== 'all') return;
    if (inSeason() && !shelfHidden()) shelf(c, host);
    else entry(c, host);
  };

  /* ---------- colours: roles, palettes, brand kit ---------- */
  var ROLE_ORDER = ['primary', 'secondary', 'accent', 'tan', 'frost', 'light', 'dark', 'ink', 'gold', 'gold-hi', 'gold-lo', 'primary-2', 'secondary-2', 'accent-2', 'tan-2', 'light-2'];
  var ROLE_NAME = { primary: 'Main', secondary: 'Second', accent: 'Accent', tan: 'Warm', frost: 'Frost', light: 'Light', dark: 'Ink', ink: 'Line', gold: 'Foil', 'gold-hi': 'Shine', 'gold-lo': 'Depth' };
  var BASE_ROLE = { 'primary-2': 'primary', 'secondary-2': 'secondary', 'accent-2': 'accent', 'tan-2': 'tan', 'light-2': 'light', 'gold-hi': 'gold', 'gold-lo': 'gold' };
  var PALS = {
    colour: [['classic', 'Classic', null],
      ['nordic', 'Nordic', { primary: '#A63A37', secondary: '#3F5F57', accent: '#C7A15C', light: '#F3EEE6', frost: '#7E9FB8', dark: '#2B2A2E', tan: '#B98A60' }],
      ['frost', 'Frost blue', { primary: '#3E6E9E', secondary: '#7FA6C2', accent: '#C9D9E6', light: '#FFFFFF', frost: '#8FB6D4', dark: '#203246', tan: '#B7C9D8' }],
      ['blush', 'Sage & blush', { primary: '#D49A98', secondary: '#8BA78C', accent: '#C9A56C', light: '#FBF4EE', frost: '#A9C3C9', dark: '#4A3B36', tan: '#C9A27E' }],
      ['midnight', 'Midnight gold', { primary: '#1F2B47', secondary: '#24493D', accent: '#D2A85A', light: '#F4EBDA', frost: '#B6C6DA', dark: '#121826', tan: '#9C7B55' }],
      ['candy', 'Candy', { primary: '#EE6A8C', secondary: '#58C2A0', accent: '#FFC857', light: '#FFF8F0', frost: '#8FD0F0', dark: '#3B2A3A', tan: '#E6A57A' }],
      ['mono', 'One ink', { primary: '#1E1E22', secondary: '#1E1E22', accent: '#1E1E22', light: '#FFFFFF', frost: '#1E1E22', dark: '#1E1E22', tan: '#1E1E22' }]],
    line: [['classic', 'Evergreen', null], ['black', 'Black', { ink: '#17171A', accent: '#17171A' }], ['navy', 'Navy & gold', { ink: '#1D2B4A', accent: '#B4873C' }],
      ['burgundy', 'Burgundy', { ink: '#6E1F2E', accent: '#B4873C' }], ['allgold', 'All gold', { ink: '#B4873C', accent: '#B4873C' }], ['white', 'White', { ink: '#FFFFFF', accent: '#F1DDA6' }]],
    gold: [['classic', 'Gold', null], ['rose', 'Rose gold', { gold: '#D39A86', 'gold-hi': '#F6DCD0', 'gold-lo': '#9C5E4C' }], ['silver', 'Silver', { gold: '#B9BEC6', 'gold-hi': '#F2F4F7', 'gold-lo': '#7C838E' }],
      ['copper', 'Copper', { gold: '#C27A4A', 'gold-hi': '#F0C7A2', 'gold-lo': '#8A4B26' }], ['champagne', 'Champagne', { gold: '#D9C29A', 'gold-hi': '#F7EEDC', 'gold-lo': '#A58B5F' }]]
  };
  function famOf(style) { return style === 'line' ? 'line' : style === 'gold' ? 'gold' : 'colour'; }
  function styleOfLayer(l) { var id = String(l.assetId || '').replace(/^xmas:/, ''); return byId[id] ? byId[id].style : id.split('-')[0]; }
  function parseSvg(svg) {
    try { var doc = new DOMParser().parseFromString(String(svg || ''), 'image/svg+xml'); var r = doc.documentElement; return r && String(r.localName).toLowerCase() === 'svg' && !doc.getElementsByTagName('parsererror').length ? r : null; } catch (e) { return null; }
  }
  function paintOf(n) {
    if (String(n.localName).toLowerCase() === 'stop') return n.getAttribute('stop-color');
    var f = n.getAttribute('fill'), s = n.getAttribute('stroke');
    if (f && f !== 'none' && !/^url/i.test(f)) return f;
    if (s && s !== 'none' && !/^url/i.test(s)) return s;
    return null;
  }
  /* role -> colour, in a stable order, read from the markup itself. */
  function rolesOf(svg) {
    var r = parseSvg(svg), out = {};
    if (!r) return out;
    [].forEach.call(r.querySelectorAll('[data-role]'), function (n) { var role = n.getAttribute('data-role'), col = paintOf(n); if (role && col && !out[role]) out[role] = col; });
    return out;
  }
  function recolor(svg, map) {
    var r = parseSvg(svg);
    if (!r) return svg;
    [].forEach.call(r.querySelectorAll('[data-role]'), function (n) {
      var col = map[n.getAttribute('data-role')];
      if (!col) return;
      if (String(n.localName).toLowerCase() === 'stop') { n.setAttribute('stop-color', col); return; }
      var f = n.getAttribute('fill'), s = n.getAttribute('stroke');
      if (f && f !== 'none' && !/^url/i.test(f)) n.setAttribute('fill', col);
      if (s && s !== 'none' && !/^url/i.test(s)) n.setAttribute('stroke', col);
    });
    return new XMLSerializer().serializeToString(r);
  }
  /* colour maths for the shade roles: keep each shade's relation to its base colour */
  function hexToHsl(hx) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hx || '').trim());
    if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) { var d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    var f = function (p, q, t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    var to = function (x) { var v = Math.round(x * 255).toString(16); return v.length < 2 ? '0' + v : v; };
    return ('#' + to(f(p, q, h + 1 / 3)) + to(f(p, q, h)) + to(f(p, q, h - 1 / 3))).toUpperCase();
  }
  function shift(fromBase, fromShade, toBase) {
    var a = hexToHsl(fromBase), b = hexToHsl(fromShade), t = hexToHsl(toBase);
    if (!a || !b || !t) return toBase;
    var ds = a[1] < 0.06 ? 0 : b[1] - a[1];
    return hslToHex(t[0] + (a[1] < 0.06 || t[1] < 0.06 ? 0 : b[0] - a[0]), t[1] + ds, t[2] + (b[2] - a[2]));
  }
  function toHex(v) { var C = COL(); try { return C && C.hex6 ? C.hex6(v).toUpperCase() : String(v); } catch (e) { return String(v); } }
  /* A new colour for base roles; each shade role follows its base the way it did before. */
  function expand(cur, next, style) {
    var orig = (IX && IX.palettes[style]) || {};
    var out = {};
    Object.keys(next).forEach(function (r) { if (next[r]) out[r] = toHex(next[r]); });
    Object.keys(cur).forEach(function (r) {
      var b = BASE_ROLE[r];
      if (!b || out[r] || !out[b]) return;
      var baseWas = cur[b] || orig[b], shadeWas = cur[r];
      out[r] = shift(baseWas, shadeWas, out[b]);
    });
    return out;
  }
  function setColours(c, id, map, key) {
    var l = c.L(id);
    if (!l || l.type !== 'svg') return;
    var next = recolor(l.svg, map);
    if (next !== l.svg) c.patch(id, { svg: next }, key);
  }
  function brandMap(style, kit) {
    var cols = (kit || []).filter(Boolean);
    if (!cols.length) return null;
    var lum = function (hx) { var h = hexToHsl(hx); return h ? h[2] : 0.5; };
    var sorted = cols.slice().sort(function (a, b) { return lum(a) - lum(b); });
    var darkest = sorted[0], lightest = sorted[sorted.length - 1];
    var mid = cols.filter(function (x) { var v = lum(x); return v > 0.15 && v < 0.85; });
    var p = mid[0] || cols[0], s2 = mid[1] || cols[1] || p, a = mid[2] || cols[2] || s2;
    if (style === 'line') return { ink: darkest, accent: p };
    if (style === 'gold') { var g = hexToHsl(p); return { gold: p, 'gold-hi': hslToHex(g[0], g[1], Math.min(0.92, g[2] + 0.3)), 'gold-lo': hslToHex(g[0], g[1], Math.max(0.12, g[2] - 0.22)) }; }
    var m = { primary: p, secondary: s2, accent: a, tan: a, frost: s2 };
    if (lum(lightest) > 0.85) m.light = lightest;
    if (lum(darkest) < 0.2) m.dark = darkest;
    return m;
  }
  /* The colours UI, used by the toolbar popover and the Edit panel. */
  function colourUI(c, l, host, onDone) {
    var style = styleOfLayer(l);
    var cur = rolesOf(l.svg);
    var roles = ROLE_ORDER.filter(function (r) { return cur[r] && ROLE_NAME[r]; });
    var sw = c.h('<div class="xm-roles" data-le-help="el.xmas.colours"></div>');
    roles.forEach(function (r) {
      var b = c.ui.swatchBtn(cur[r], ROLE_NAME[r], function (btn) {
        var key = c.gesture();
        c.colorPop(btn, { value: rolesOf(c.L(l.id).svg)[r] || cur[r], title: ROLE_NAME[r] + ' colour', onChange: function (v, k) {
          var now = rolesOf(c.L(l.id).svg), m = {}; m[r] = v;
          setColours(c, l.id, expand(now, m, style), k || key);
        } });
      });
      b.setAttribute('data-role-btn', r);
      sw.appendChild(b);
    });
    host.appendChild(sw);
    var pals = c.h('<div class="xm-pals" role="group" aria-label="Holiday palettes" data-le-help="el.xmas.palette"></div>');
    var fam = PALS[famOf(style)];
    var orig = (IX && IX.palettes[style]) || {};
    fam.forEach(function (p) {
      var map = p[2] || orig;
      var dots = ['primary', 'secondary', 'accent', 'ink', 'gold-hi', 'gold', 'gold-lo', 'light'].filter(function (r) { return map[r]; }).slice(0, 4);
      var b = c.h('<button type="button" class="xm-pal" data-pal="' + p[0] + '" aria-label="' + c.esc(p[1] + ' palette') + '"><span class="xm-dots">' + dots.map(function (r) { return '<i style="background:' + c.esc(map[r]) + '"></i>'; }).join('') + '</span><small>' + c.esc(p[1]) + '</small></button>');
      b.onclick = function () { var now = rolesOf(c.L(l.id).svg); setColours(c, l.id, expand(now, map, style)); if (onDone) onDone(); };
      pals.appendChild(b);
    });
    var C = COL();
    var kitJob = C && C.loadKit ? C.loadKit() : Promise.resolve(C && C.kit ? C.kit() : null);
    Promise.resolve(kitJob).then(function (kit) {
      var cols = kit && kit.colors || [];
      var b = c.h('<button type="button" class="xm-pal is-brand" data-pal="brand" data-le-help="el.xmas.brand" aria-label="Use my brand kit colours"><span class="xm-dots">' + (cols.length ? cols.slice(0, 4).map(function (x) { return '<i style="background:' + c.esc(x) + '"></i>'; }).join('') : c.ic('brand')) + '</span><small>My brand</small></button>');
      b.onclick = function () {
        var m = brandMap(style, cols);
        if (!m) { c.toast('Add colours to your brand kit first.'); c.openPanel('brand'); return; }
        var now = rolesOf(c.L(l.id).svg);
        setColours(c, l.id, expand(now, m, style));
        if (onDone) onDone();
      };
      pals.appendChild(b);
    });
    host.appendChild(pals);
  }
  function isXmas(l) { return !!(l && l.type === 'svg' && /^xmas:/.test(l.assetId || '') && l.svg); }
  CMDS.xmasColors = function (c, arg, el) {
    var l = c.one();
    if (!isXmas(l)) return;
    index().catch(function () {}).then(function () {
      var body = c.h('<div class="xm-pop"></div>');
      colourUI(c, l, body, function () { c.closePop(); });
      body.appendChild(c.h('<p class="sx-note is-muted">Each colour keeps its light and shade. Replace all and your brand kit see these colours too.</p>'));
      c.openPop(el, body, { title: 'Colours', cls: 'is-color' });
    });
  };
  var editRender = P.edit && P.edit.render;
  if (editRender) {
    P.edit.render = function (c, body) {
      editRender.apply(this, arguments);
      var l = c.one();
      if (!isXmas(l)) return;
      var note = [].slice.call(body.querySelectorAll('.sx-note')).filter(function (n) { return /original colou?rs/i.test(n.textContent); })[0];
      var host = note ? note.parentNode : null;
      if (note) note.remove();
      var s = host ? null : c.ui.section('Colours');
      if (s) body.appendChild(s);
      var box = c.h('<div class="xm-edit"></div>');
      (host || s.querySelector('.sx-sec-body')).appendChild(box);
      index().catch(function () {}).then(function () { colourUI(c, c.L(l.id) || l, box, function () { c.renderPanel(true); }); });
    };
  }

  /* drag and drop from the panel */
  hook('drop', function (c, d) {
    if (!d || !d.el) return false;
    var item;
    try { item = JSON.parse(d.el); } catch (e) { return false; }
    if (!item || item.kind !== 'xmas' || typeof item.id !== 'string') return false;
    insert(c, item.id, d.at);
    return true;
  });

  window.LEStudioXmas = { inSeason: inSeason, index: index, need: need, insert: insert, applyPattern: applyPattern, rolesOf: rolesOf, recolor: recolor, svg: function (id) { return SVG[id] || ''; }, item: function (id) { return byId[id] || null; } };
})();
