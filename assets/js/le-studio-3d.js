/* JustEdit Design Studio: 3D objects (docs/3D.md). The catalogue (Elements → 3D, the "3D objects" panel), the Edit panel of a
   selected object (views, angles, camera, light, finish, colours, shadow), and turning it on the canvas: the round 3D
   handle under the selection, or a double-click, starts "Rotate in 3D", where dragging the object orbits it in place.
   The layer is an image layer with model3d (le-objects.js); le-3d.js draws it. Loaded by the studio's loader map. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels;
  if (!LE || !P || P._threedReady) return;
  P._threedReady = true;
  var T = null;
  var ST = { cat: 'all', q: '', orbit: null, sync: null, tiles: 0, help: false };
  function lib() { return T ? Promise.resolve(T) : LE.threeBoot.load().then(function (x) { if (!x) throw new Error('3D did not load'); T = x; return x; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  var SVG = function (p, cls) { return '<svg class="' + (cls || 'sx-ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = {
    orbit: '<ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3a4 9 0 0 1 0 18"/><path d="m17.5 7.2 1.4 1.1-1.7.4"/>',
    cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    reset: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'
  };
  function current(c) { var l = c.one(); return l && l.model3d ? l : null; }

  /* ---------- Adding ---------- */
  var adding = false;
  function add(c, entry, at) {
    if (adding) return Promise.resolve(null);
    adding = true;
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    return lib().then(function () { return fetch(T.thumbUrl(entry.id)); }).then(function (r) {
      if (!r.ok) throw new Error('missing');
      return r.blob();
    }).then(function (b) {
      return c.ingest(new File([b], '3d-' + entry.id + '.webp', { type: 'image/webp' }));
    }).then(function (meta) {
      /* The still picture is named 3d-<id>.webp, so Uploads does not list it as one of the person's photos. */
      var k = c.center(), size = Math.round(k.k * 460);
      var x = (at ? at.x : k.x) - size / 2, y = (at ? at.y : k.y) - size / 2;
      c.scene.setTool('select');
      var id = c.scene.add({ type: 'image', src: meta.id, name: entry.name, x: x, y: y, w: size, h: size, model3d: T.defaults(entry) });
      try { var rec = c.lsGet('le-3d-recent', []).filter(function (r) { return r !== entry.id; }); rec.unshift(entry.id); c.lsSet('le-3d-recent', rec.slice(0, 12)); } catch (e) { /* storage off */ }
      c.markDirty();
      if (!T.supported()) c.toast('This browser has 3D drawing (WebGL) turned off, so the object is added as a still picture.', { ms: 6000 });
      /* Edit keeps the way back: Back in its header and a cleared selection both return to 3D objects. */
      var from = c.S.panel === 'threed' && !(c.S.panelOpts && c.S.panelOpts.replace) ? { id: 'threed', opts: { back: 'elements' } } : null;
      var eo = c.isPhone && c.isPhone() ? { sheet: 'peek' } : {};
      if (from && c.editFrom) c.editFrom(from, eo); else c.openPanel('edit', eo);
      return id;
    }).catch(function () {
      c.toast('That 3D object did not download. Check your connection and try again.');
      return null;
    }).then(function (id) { adding = false; return id; });
  }

  /* ---------- The catalogue ---------- */
  function tile(c, m) {
    var b = c.h('<button type="button" class="s3-tile" data-model="' + esc(m.id) + '" aria-label="' + esc(m.name) + ', 3D" title="' + esc(m.name) + '"><img alt="" loading="lazy" decoding="async" width="128" height="128" src="' + esc(T.thumbUrl(m.id)) + '"></button>');
    b.onclick = function () { add(c, m); };
    b.draggable = true;
    b.addEventListener('dragstart', function (e) { try { e.dataTransfer.setData('text/plain', '3d:' + m.id); e.dataTransfer.effectAllowed = 'copy'; } catch (er) { /* ignore */ } });
    return b;
  }
  function browse(c, host, opts) {
    opts = opts || {};
    if (opts.q != null) ST.q = String(opts.q);
    var wrap = c.h('<div class="s3-wrap s3-browse" aria-busy="true"><div class="le-load-wait"><span class="skel skel-cards"></span></div></div>');
    host.appendChild(wrap);
    lib().then(function () { return T.manifest(); }).then(function (man) {
      wrap.innerHTML = '';
      wrap.removeAttribute('aria-busy');
      if (!T.supported()) wrap.appendChild(c.h('<p class="sx-note s3-note" role="note">3D drawing (WebGL) is off in this browser, so objects are added as still pictures and cannot be turned.</p>'));
      var bar = c.h('<div class="s3-bar"><label class="s3-search">' + SVG(IC.search) + '<input type="search" class="sx-input" placeholder="Search ' + man.models.length + ' 3D objects" aria-label="Search 3D objects" data-le-help="td.browse" data-le-help-at="none"></label></div>');
      var input = bar.querySelector('input');
      input.value = ST.q;
      wrap.appendChild(bar);
      var chips = c.h('<div class="sx-chips is-scroll s3-chips" role="group" aria-label="3D object categories"></div>');
      [{ id: 'all', title: 'All' }].concat(man.cats).forEach(function (k) {
        var ch = c.h('<button type="button" class="sx-chip" aria-pressed="' + (ST.cat === k.id) + '">' + esc(k.title) + '</button>');
        ch.onclick = function () { ST.cat = k.id; ST.q = ''; input.value = ''; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === ch)); }); draw(); };
        chips.appendChild(ch);
      });
      wrap.appendChild(chips);
      var list = c.h('<div class="s3-list"></div>');
      wrap.appendChild(list);
      function grid(models) { var g = c.h('<div class="s3-grid" role="list"></div>'); models.forEach(function (m) { var t = tile(c, m); t.setAttribute('role', 'listitem'); g.appendChild(t); }); return g; }
      function draw() {
        list.innerHTML = '';
        var q = ST.q.trim().toLowerCase();
        if (q) {
          var words = q.split(/\s+/);
          var hits = man.models.filter(function (m) { var hay = (m.name + ' ' + m.tags.join(' ') + ' ' + m.cat).toLowerCase(); return words.every(function (w) { return hay.indexOf(w) >= 0; }); });
          list.appendChild(hits.length ? grid(hits) : c.h('<p class="sx-note">No 3D object matches “' + esc(ST.q) + '”. Try heart, coin, rocket or face.</p>'));
          return;
        }
        if (ST.cat !== 'all') { list.appendChild(grid(man.models.filter(function (m) { return m.cat === ST.cat; }))); return; }
        var rec = (c.lsGet('le-3d-recent', []) || []).map(function (id) { return man.byId[id]; }).filter(Boolean);
        if (rec.length) { var rs = c.ui.section('Recently used'); rs.querySelector('.sx-sec-body').appendChild(grid(rec.slice(0, 6))); list.appendChild(rs); }
        man.cats.forEach(function (k) {
          var ms = man.models.filter(function (m) { return m.cat === k.id; });
          var s = c.ui.section(k.title, '<button type="button" class="sx-link">See all</button>');
          /* Inside Elements a category is a page of its own (Back keeps this list where it was); elsewhere the chip changes. */
          s.querySelector('.sx-link').onclick = function () {
            if (opts.push) { opts.push({ id: '3d:' + k.id, title: k.title, render: function (pg) { pg.appendChild(grid(ms)); } }); return; }
            ST.cat = k.id; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x.textContent === k.title)); }); draw();
          };
          s.querySelector('.sx-sec-body').appendChild(grid(ms.slice(0, opts.short ? 3 : 6)));
          list.appendChild(s);
        });
      }
      var t0 = 0;
      input.addEventListener('input', function () { clearTimeout(t0); t0 = setTimeout(function () { ST.q = input.value; draw(); }, 120); });
      draw();
    }).catch(function () {
      wrap.removeAttribute('aria-busy');
      wrap.innerHTML = '<p class="sx-note">The 3D objects did not download. Check your connection and open this again.</p>';
    });
  }

  /* ---------- Editing a selected object ---------- */
  function setView(c, id, patch, key) {
    var l = c.L(id);
    if (!l || !l.model3d) return;
    c.patch(id, { model3d: Object.assign({}, l.model3d, patch) }, key);
  }
  var drafted = {};
  function draft(c, id) {
    if (!T) return;
    T.setDraft(id, true);
    clearTimeout(drafted[id]);
    drafted[id] = setTimeout(function () { T.setDraft(id, false); delete drafted[id]; if (c.scene._mark) c.scene._mark(); }, 260);
  }
  function near(a, b) { var d = Math.abs(((a - b) % 360 + 540) % 360 - 180); return d < 0.6; }
  function viewOn(p, v) { return near(p.rx, v.rx) && near(p.ry, v.ry) && near(p.rz || 0, v.rz || 0); }

  function edit(c, body) {
    var l = current(c);
    if (!l) return;
    var host = c.h('<div class="s3-edit"></div>');
    body.appendChild(host);
    body = host;
    var id = l.id;
    var wait = c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>');
    body.appendChild(wait);
    lib().then(function () { return T.manifest().catch(function () { return { byId: {} }; }); }).then(function (man) {
      wait.remove();
      if (!c.L(id) || !c.L(id).model3d) return;
      build(c, body, id, man);
    }, function () { wait.innerHTML = '<p class="sx-note">The 3D controls did not download. Check your connection and select the object again.</p>'; });
  }

  function build(c, body, id, man) {
    var p0 = c.L(id).model3d;
    var entry = man.byId[p0.id] || { id: p0.id, name: '3D object', main: '#7B5CFF' };
    var gl = T.supported();
    if (!gl) body.appendChild(c.h('<p class="sx-note s3-note" role="note">3D drawing (WebGL) is off in this browser, so this object shows a still picture. Your settings are kept and appear in browsers that have it.</p>'));

    /* Rotate in 3D: the first thing, one primary action. */
    var top = c.h('<div class="s3-top"><button type="button" class="btn btn-primary s3-orbit" aria-pressed="false">' + SVG(IC.orbit) + '<span>Rotate in 3D</span></button>' +
      '<button type="button" class="btn btn-ghost s3-swap">' + SVG(IC.swap) + '<span>Change</span></button></div>');
    top.querySelector('.s3-orbit').onclick = function () { if (ST.orbit) stopOrbit(c); else startOrbit(c, id); };
    top.querySelector('.s3-orbit').disabled = !gl;
    top.querySelector('.s3-swap').onclick = function () { c.openPanel('threed', { back: 'edit', replace: id }); };
    body.appendChild(top);
    body.appendChild(c.h('<p class="s3-hint" data-le-help="td.rotate">Drag the object to turn it, or pick a view.</p>'));

    /* Views: tiles that show this object from each angle. */
    var vs = c.ui.section('Views');
    vs.setAttribute('data-le-help', 'td.views');
    var vg = c.h('<div class="s3-views" role="group" aria-label="Views"></div>');
    var tiles = [];
    T.VIEWS.forEach(function (v) {
      var b = c.h('<button type="button" class="s3-view" aria-pressed="false"><span class="s3-view-art"><img alt="" src="' + esc(T.thumbUrl(p0.id)) + '"></span><span class="s3-view-t">' + esc(v.name) + '</span></button>');
      b.onclick = function () { setView(c, id, { rx: v.rx, ry: v.ry, rz: v.rz || 0 }); sync(); };
      b._v = v;
      tiles.push(b);
      vg.appendChild(b);
    });
    vs.querySelector('.sx-sec-body').appendChild(vg);
    body.appendChild(vs);
    var job = ++ST.tiles;
    var tileKey = '';
    function paintTiles() {
      var p = c.L(id) && c.L(id).model3d;
      if (!p || !gl) return;
      var k = JSON.stringify([p.id, p.light, p.finish, p.main, p.accent, p.shadow]);
      if (k === tileKey) return;
      tileKey = k;
      var mine = ++ST.tiles;
      job = mine;
      var dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.round(84 * dpr);
      tiles.reduce(function (chain, b) {
        return chain.then(function () {
          if (job !== mine || !b.isConnected) return;
          return T.render(Object.assign({}, p, { rx: b._v.rx, ry: b._v.ry, rz: b._v.rz || 0, fov: 30, zoom: 1 }), S, S).then(function (cv) {
            if (job !== mine) return;
            var art = b.querySelector('.s3-view-art');
            cv.className = 's3-view-cv';
            art.innerHTML = '';
            art.appendChild(cv);
          });
        });
      }, Promise.resolve()).catch(function () {});
    }

    /* Angles and camera. */
    var as = c.ui.section('Angle');
    as.setAttribute('data-le-help', 'td.angles');
    var ab = as.querySelector('.sx-sec-body');
    var deg = function (v) { return Math.round(v) + '°'; };
    function sl(label, key, min, max, fmt, reset, help) {
      var s = c.ui.slider({ label: label, min: min, max: max, value: c.L(id).model3d[key], reset: reset, fmt: fmt, onInput: function (v, k) { draft(c, id); var o = {}; o[key] = v; setView(c, id, o, k); }, onEnd: function () { sync(); } });
      if (help) s.setAttribute('data-le-help', help);
      s._key = key;
      return s;
    }
    var sliders = [sl('Tilt', 'rx', -180, 180, deg, 0), sl('Turn', 'ry', -180, 180, deg, 0), sl('Roll', 'rz', -180, 180, deg, 0)];
    sliders.forEach(function (s) { ab.appendChild(s); });
    body.appendChild(as);
    var cs = c.ui.section('Camera');
    cs.setAttribute('data-le-help', 'td.camera');
    var cb = cs.querySelector('.sx-sec-body');
    var persp = sl('Perspective', 'fov', 10, 75, function (v) { return v <= 16 ? 'Flat' : v >= 55 ? 'Wide' : Math.round(v) + '°'; }, 30);
    var zoom = c.ui.slider({ label: 'Size in frame', min: 60, max: 160, value: Math.round(c.L(id).model3d.zoom * 100), reset: 100, fmt: function (v) { return Math.round(v) + '%'; }, onInput: function (v, k) { draft(c, id); setView(c, id, { zoom: v / 100 }, k); }, onEnd: function () { sync(); } });
    zoom._key = 'zoom';
    cb.appendChild(persp); cb.appendChild(zoom);
    sliders.push(persp, zoom);
    body.appendChild(cs);

    /* Light and finish. */
    var ls = c.ui.section('Light');
    ls.setAttribute('data-le-help', 'td.light');
    var lseg = c.ui.seg(T.LIGHTS, c.L(id).model3d.light, function (v) { setView(c, id, { light: v }); sync(); }, 'sx-seg-sm sx-seg-fill');
    ls.querySelector('.sx-sec-body').appendChild(lseg);
    body.appendChild(ls);
    var fs = c.ui.section('Finish');
    fs.setAttribute('data-le-help', 'td.finish');
    var fseg = c.ui.seg(T.FINISHES, c.L(id).model3d.finish, function (v) { setView(c, id, { finish: v }); sync(); }, 'sx-seg-sm sx-seg-fill');
    fs.querySelector('.sx-sec-body').appendChild(fseg);
    body.appendChild(fs);

    /* Colours: the main colour and the accent, with a row of quick picks for the main one. */
    var co = c.ui.section('Colours', '<button type="button" class="sx-link s3-ownc">Original</button>');
    co.setAttribute('data-le-help', 'td.colours');
    var cbd = co.querySelector('.sx-sec-body');
    var sw = c.h('<div class="s3-colors"></div>');
    function colorBtn(role, label) {
      var cur = c.L(id).model3d[role] || (role === 'main' ? entry.main : entry.accent);
      if (!cur) return null;
      var b = c.ui.swatchBtn(cur, label, function (btn) {
        c.colorPop(btn, { value: c.L(id).model3d[role] || cur, title: label, onChange: function (v, key) { if (typeof v !== 'string') return; var o = {}; o[role] = v; setView(c, id, o, key); var i = btn.querySelector('i'); if (i) i.style.background = v; } });
      });
      b.setAttribute('data-role', role);
      return b;
    }
    var mb = colorBtn('main', 'Main colour'), xb = colorBtn('accent', 'Accent');
    if (mb) sw.appendChild(mb);
    if (xb) sw.appendChild(xb);
    cbd.appendChild(sw);
    var quick = c.h('<div class="s3-quick" role="group" aria-label="Quick colours"></div>');
    ['#FF5E62', '#FF8A3D', '#FFC53A', '#35C46A', '#1FC2A7', '#3B7BFF', '#7B5CFF', '#FF78B2', '#F5F5F8', '#24212F'].forEach(function (hx) {
      var q = c.h('<button type="button" class="s3-q" aria-label="Main colour ' + hx + '" title="' + hx + '"><i style="background:' + hx + '"></i></button>');
      q.onclick = function () { setView(c, id, { main: hx }); sync(); };
      quick.appendChild(q);
    });
    cbd.appendChild(quick);
    co.querySelector('.s3-ownc').onclick = function () { setView(c, id, { main: null, accent: null }); sync(); };
    body.appendChild(co);

    /* Shadow, reset. */
    var sh = c.ui.toggle('Shadow', c.L(id).model3d.shadow !== false, function (on) { setView(c, id, { shadow: on }); sync(); }, 'A soft shadow under the object');
    sh.setAttribute('data-le-help', 'td.shadow');
    body.appendChild(sh);
    var rs = c.h('<button type="button" class="btn btn-ghost sx-block s3-reset" data-le-help="td.reset">' + SVG(IC.reset) + '<span>Reset view</span></button>');
    rs.onclick = function () { var d = T.defaults(entry); setView(c, id, { rx: d.rx, ry: d.ry, rz: d.rz, fov: d.fov, zoom: d.zoom, light: d.light, finish: d.finish, shadow: true }); sync(); };
    body.appendChild(rs);

    /* Keep the controls in step with the layer (undo, redo, the canvas handle). */
    function setSeg(seg, v) { seg.querySelectorAll('button').forEach(function (b, i) { var opts = seg === lseg ? T.LIGHTS : T.FINISHES; b.setAttribute('aria-pressed', String(opts[i][0] === v)); }); }
    function sync() {
      if (!body.isConnected) return;
      var l = c.L(id);
      if (!l || !l.model3d) return;
      var p = l.model3d;
      sliders.forEach(function (s) { if (s.contains(document.activeElement) && document.activeElement.type === 'number') return; s.set(s._key === 'zoom' ? Math.round(p.zoom * 100) : p[s._key]); });
      tiles.forEach(function (b) { b.setAttribute('aria-pressed', String(viewOn(p, b._v))); });
      setSeg(lseg, p.light); setSeg(fseg, p.finish);
      var inp = sh.querySelector('input'); if (inp) inp.checked = p.shadow !== false;
      [['main', mb], ['accent', xb]].forEach(function (x) { if (!x[1]) return; var v = p[x[0]] || (x[0] === 'main' ? entry.main : entry.accent); var i = x[1].querySelector('i'); if (i) i.style.background = v; });
      paintTiles();
    }
    ST.sync = sync;
    sync();
  }

  /* ---------- Rotate in 3D on the canvas ---------- */
  var handle = null, raf = 0;
  function ensureHandle(c) {
    if (handle) return handle;
    handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 's3-handle';
    handle.hidden = true;
    handle.setAttribute('aria-label', 'Rotate in 3D: drag to turn the object, or press to start');
    handle.setAttribute('title', 'Rotate in 3D (drag)');
    handle.innerHTML = SVG(IC.orbit) + '<span>3D</span>';
    document.body.appendChild(handle);
    dragOn(c, handle, function () { var l = current(c); return l && l.id; }, function () { var l = current(c); if (l) { if (ST.orbit) stopOrbit(c); else startOrbit(c, l.id); } });
    handle.addEventListener('keydown', function (e) {
      var l = current(c);
      if (!l) return;
      var d = e.shiftKey ? 15 : 5, o = null;
      if (e.key === 'ArrowLeft') o = { ry: l.model3d.ry - d }; else if (e.key === 'ArrowRight') o = { ry: l.model3d.ry + d };
      else if (e.key === 'ArrowUp') o = { rx: l.model3d.rx - d }; else if (e.key === 'ArrowDown') o = { rx: l.model3d.rx + d };
      if (!o) return;
      e.preventDefault(); e.stopPropagation();
      setView(c, l.id, o, 'k3d' + l.id + (e.repeat ? '' : Date.now()));
      if (ST.sync) ST.sync();
    });
    return handle;
  }
  /* A drag on el turns the layer: right turns it, down tilts it towards you. Shift keeps one direction. One undo step. */
  function dragOn(c, el, idOf, onTap) {
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var id = idOf();
      var l = id && c.L(id);
      if (!l || !l.model3d || !T || !T.supported()) { if (onTap && l && l.model3d) onTap(); return; }
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      var x0 = e.clientX, y0 = e.clientY, p0 = l.model3d, key = c.gesture(), moved = false, axis = null;
      var k = 180 / Math.max(240, Math.min(560, (c.scene.screenRect(id) || { width: 360 }).width * 1.4));
      el.classList.add('is-dragging');
      document.documentElement.classList.add('s3-turning');
      function move(ev) {
        var dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        moved = true;
        if (ev.shiftKey && !axis) axis = Math.abs(dx) > Math.abs(dy) ? 'y' : 'x';
        if (!ev.shiftKey) axis = null;
        T.setDraft(id, true);
        setView(c, id, { ry: p0.ry + (axis === 'x' ? 0 : dx * k), rx: p0.rx + (axis === 'y' ? 0 : dy * k) }, key);
      }
      function up() {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.classList.remove('is-dragging');
        document.documentElement.classList.remove('s3-turning');
        T.setDraft(id, false);
        if (c.scene._mark) c.scene._mark();
        if (!moved && onTap) onTap();
        if (ST.sync) ST.sync();
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }
  var shield = null;
  function startOrbit(c, id) {
    if (!T || !T.supported()) return;
    stopOrbit(c);
    shield = document.createElement('div');
    shield.className = 's3-shield';
    shield.setAttribute('role', 'application');
    shield.setAttribute('aria-label', 'Rotate in 3D: drag to turn the object; arrow keys turn it; Escape or Done to finish');
    shield.tabIndex = 0;
    shield.innerHTML = '<span class="s3-ring" aria-hidden="true"></span><button type="button" class="s3-done">Done</button>';
    document.body.appendChild(shield);
    ST.orbit = { id: id };
    dragOn(c, shield, function () { return id; }, null);
    shield.querySelector('.s3-done').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    shield.querySelector('.s3-done').onclick = function () { stopOrbit(c); };
    shield.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stopOrbit(c); return; }
      handle && handle.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, shiftKey: e.shiftKey, repeat: e.repeat, bubbles: false, cancelable: true }));
      if (/^Arrow/.test(e.key)) e.preventDefault();
    });
    /* Anywhere else ends it. */
    setTimeout(function () { document.addEventListener('pointerdown', outside, true); }, 0);
    shield.focus({ preventScroll: true });
    paintOrbitBtn(true);
    place(c);
  }
  function outside(e) { if (shield && !shield.contains(e.target) && !(handle && handle.contains(e.target)) && !(e.target.closest && e.target.closest('.s3-edit'))) stopOrbit(window.LEStudio); }
  function stopOrbit(c) {
    document.removeEventListener('pointerdown', outside, true);
    if (shield && shield.parentNode) shield.parentNode.removeChild(shield);
    shield = null;
    ST.orbit = null;
    paintOrbitBtn(false);
    if (c) place(c);
  }
  function paintOrbitBtn(on) {
    document.querySelectorAll('.s3-orbit').forEach(function (b) { b.setAttribute('aria-pressed', String(on)); var s = b.querySelector('span'); if (s) s.textContent = on ? 'Done turning' : 'Rotate in 3D'; });
    if (handle) handle.classList.toggle('is-on', !!on);
  }
  /* The handle sits under the selection box; the shield covers the object while turning. */
  function place(c) {
    var l = current(c);
    var busy = c.S.tool === 'crop' || c.S.editing || c.S.preview || !document.body.contains(c.E.stage);
    var h = ensureHandle(c);
    if (!l || busy || (l.locked)) { h.hidden = true; if (ST.orbit) stopOrbit(c); return; }
    var r = c.scene.screenRect(l.id), s = c.E.stage.getBoundingClientRect();
    if (!r) { h.hidden = true; return; }
    /* Beside the box, on the right (the floating tools sit under it, the 2D rotate knob above). */
    var hw = (h.offsetWidth || 70) / 2 + 20, x = r.right + hw, y = r.top + r.height / 2;
    if (x > s.right - hw + 14) x = Math.max(s.left + hw - 14, r.left - hw);
    y = Math.max(s.top + 24, Math.min(s.bottom - 24, y));
    var vis = x > s.left && x < s.right && y > s.top && y < s.bottom;
    h.hidden = !vis;
    h.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-50%)';
    if (shield) {
      if (ST.orbit && ST.orbit.id !== l.id) { stopOrbit(c); return; }
      shield.style.left = Math.round(r.left) + 'px'; shield.style.top = Math.round(r.top) + 'px';
      shield.style.width = Math.round(r.width) + 'px'; shield.style.height = Math.round(r.height) + 'px';
    }
  }
  function loop(c) {
    cancelAnimationFrame(raf);
    var tick = function () {
      if (!current(c)) { if (handle) handle.hidden = true; if (ST.orbit) stopOrbit(c); raf = 0; return; }
      place(c);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  /* ---------- Registration ---------- */
  var H = P._hooks = P._hooks || {};
  P._threedEdit = function (c, body) { edit(c, body); };
  P._threedBrowse = function (c, host, o) { if (!T) lib().catch(function () {}); browse(c, host, o); };
  P._threedAdd = function (c, idOrEntry, at) { return lib().then(function () { return T.manifest(); }).then(function (m) { var e = typeof idOrEntry === 'string' ? m.byId[idOrEntry] : idOrEntry; if (!e) throw new Error('Unknown 3D object'); return add(c, e, at); }); };
  P.threed = {
    eyebrow: 'Elements', title: '3D objects', sheet: 'half',
    render: function (c, body, o) {
      /* "Change object": a pick swaps the model of the selected layer, keeping its view and colours. */
      if (o && o.replace) {
        body.appendChild(c.h('<p class="sx-note">Pick an object to put in its place. The view and finish stay.</p>'));
        var host = c.h('<div></div>');
        body.appendChild(host);
        browse(c, host);
        host.addEventListener('click', function (e) {
          var t = e.target.closest && e.target.closest('.s3-tile');
          if (!t) return;
          e.stopPropagation(); e.preventDefault();
          var l = c.L(o.replace);
          if (!l || !l.model3d) return;
          var mid = t.getAttribute('data-model');
          T.manifest().then(function (man) {
            var en = man.byId[mid];
            if (!en) return;
            c.patch(l.id, { name: en.name, model3d: Object.assign({}, l.model3d, { id: mid, main: null, accent: null }) });
            c.scene.select([l.id]);
            c.openPanel('edit', {});
          });
        }, true);
        return;
      }
      browse(c, body);
    }
  };
  (P._cmds = P._cmds || {}).threed = function (c, arg) {
    var l = current(c);
    if (arg === 'rotate' && l) { if (ST.orbit) stopOrbit(c); else startOrbit(c, l.id); return; }
    if (arg === 'edit' && l) { c.openPanel('edit', {}); return; }
    if (arg === 'reset' && l) { lib().then(function () { return T.manifest(); }).then(function (m) { var d = T.defaults(m.byId[l.model3d.id] || { id: l.model3d.id }); setView(c, l.id, { rx: d.rx, ry: d.ry, rz: d.rz, fov: d.fov, zoom: d.zoom }); if (ST.sync) ST.sync(); }); return; }
    c.openPanel('threed', { back: 'elements' });
  };
  (H.select = H.select || []).push(function (c) { if (current(c)) { lib().catch(function () {}); loop(c); } else { if (handle) handle.hidden = true; if (ST.orbit) stopOrbit(c); } });
  (H.history = H.history || []).push(function () { if (ST.sync) setTimeout(function () { if (ST.sync) ST.sync(); }, 0); });
  (H.escape = H.escape || []).push(function (c) { if (ST.orbit) { stopOrbit(c); return true; } });
  /* Double-click on the object (le-objects.js emits model3d) starts turning it. */
  var bound = null;
  function bind(c) {
    if (!c || !c.scene || bound === c.scene) return;
    bound = c.scene;
    c.scene.on('model3d', function (e) { if (e && e.id) { lib().then(function () { if (T.supported()) startOrbit(c, e.id); }); } });
  }
  /* Drops from the catalogue onto the canvas. */
  document.addEventListener('drop', function (e) {
    var c = window.LEStudio;
    var v = '';
    try { v = e.dataTransfer && e.dataTransfer.getData('text/plain') || ''; } catch (er) { v = ''; }
    if (!c || !/^3d:[a-z0-9-]{1,48}$/.test(v) || !c.E.stage.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    var at = c.docPoint ? c.docPoint(e) : null;
    P._threedAdd(c, v.slice(3), at);
  }, true);
  var c0 = window.LEStudio;
  if (c0) { bind(c0); if (current(c0)) loop(c0); }
  (H.init = H.init || []).push(function (c) { bind(c); });
  window.LEStudio3D = { state: function () { return ST; }, add: function (id) { return P._threedAdd(window.LEStudio, id); }, startOrbit: function () { var c = window.LEStudio, l = current(c); if (l) startOrbit(c, l.id); }, stopOrbit: function () { stopOrbit(window.LEStudio); } };
})();
