/* JustEdit Design Studio: the right-click menu and the "change all" suggestion (round 4).

   Right-click (a long press on touch, Shift+F10 or the context-menu key) on the canvas opens a menu drawn from the same action
   registry as the mini bar's More (ctx.actions in le-studio.js), grouped, with shortcuts, submenus, full keyboard use and
   placement that stays inside the window. On empty canvas: Paste, Select all, Background colour, Add page. On a phone it is a
   bottom sheet (LE.pk.sheet) with 44 px rows.

   After a font or colour change, when other elements in the design still use the old value, a small pill offers to change
   them all: one click, one undo step, every page. Once per value pair per session, never while a slider or picker is held.

   Loaded on the first selection or the first right-click (le-studio-lazy.js: id 'ctxmenu'). */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function C() { return window.LEStudio; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function now() { return Date.now(); }

  /* Icons the registry names that the core set lacks. */
  function addIcons(c) {
    var I = c && c.I;
    if (!I) return;
    if (!I.cut) I.cut = '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.2 16 18 4M15.8 16 6 4"/>';
    if (!I.paste) I.paste = '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 9h6M9 13h6M9 17h3"/>';
    if (!I.selectAll) I.selectAll = '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/>';
    if (!I.alM) I.alM = '<path d="M3 12h18"/><rect x="6" y="7" width="5" height="10" rx="1"/><rect x="13" y="9" width="5" height="6" rx="1"/>';
    if (!I.alB) I.alB = '<path d="M3 20h18"/><rect x="6" y="6" width="5" height="11" rx="1"/><rect x="13" y="10" width="5" height="7" rx="1"/>';
    if (!I.animate) I.animate = '<path d="M5 18.5c3.2-.4 5.4-2.2 6.6-5.4"/><path d="M3.5 13.5c2-.3 3.5-1.3 4.4-3"/><path d="M13 4.5v11l8-5.5z"/>';   /* Animate (le-studio-animate.js) */
    if (!I.distV) I.distV = '<path d="M4 3h16M4 21h16"/><rect x="7" y="9" width="10" height="6" rx="1"/>';
  }

  /* ================================================================ clipboard commands (the scene keeps the clipboard) */
  function rootsOf(sc, list) { return list.filter(function (l) { return !l.groupId; }); }
  function copySel(c) {
    var sc = c.scene, ids = c.sel();
    if (!ids.length) return false;
    sc._clipboard = sc._selectionTree(ids);
    sc._pasteN = 0;
    return true;
  }
  function paste(c, at) {
    var sc = c.scene;
    var list = sc._clipboard || [];
    if (!list.length) { c.toast('Copy something first (Ctrl+C).'); return; }
    var off;
    var copy = JSON.parse(JSON.stringify(list));
    if (at) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      rootsOf(sc, copy).forEach(function (l) { x0 = Math.min(x0, l.x || 0); y0 = Math.min(y0, l.y || 0); x1 = Math.max(x1, (l.x || 0) + (l.w || 0)); y1 = Math.max(y1, (l.y || 0) + (l.h || 0)); });
      if (isFinite(x0)) {
        var dx = at.x - (x0 + x1) / 2, dy = at.y - (y0 + y1) / 2;
        copy.forEach(function (l) { l.x = (l.x || 0) + dx; l.y = (l.y || 0) + dy; });
      }
      off = 0;
    } else { sc._pasteN = (sc._pasteN || 0) + 1; off = 24 * sc._pasteN; }
    sc._before(null);
    var created = sc._spawn(copy, off);
    sc._after();
    sc.select(rootsOf(sc, created).map(function (l) { return l.id; }));
  }
  function selectAll(c) {
    var ids = c.scene.layers().filter(function (l) { return !l.groupId && l.visible !== false && !l.locked && l.type !== 'adjust'; }).map(function (l) { return l.id; });
    c.scene.select(ids);
  }
  CMDS.copy = function (c) { if (copySel(c)) c.toast('Copied'); };
  CMDS.cut = function (c) {
    var ids = c.sel().filter(function (id) { var l = c.L(id); return l && !l.locked; });
    if (!ids.length || !copySel(c)) return;
    c.scene.remove(ids);
  };
  CMDS.paste = function (c) { paste(c, M.at); };
  CMDS.selectAll = function (c) { selectAll(c); };

  /* ================================================================ the menu */
  var M = { el: null, subs: [], opener: null, at: null, openedAt: 0, sheet: null, anchor: null };

  function hitAt(c, cx, cy) {
    var sc = c.scene;
    var r = sc.el.getBoundingClientRect();
    var d = sc._cssToDoc(cx - r.left, cy - r.top);
    /* the scene's own hit test, but locked things count too: their menu is the way to unlock them */
    var id = null;
    var ls = sc._doc.layers;
    for (var i = ls.length - 1; i >= 0; i--) {
      var l = ls[i];
      if (l.type === 'group' || l.type === 'adjust' || l.visible === false || sc._hidden(l)) continue;
      if (sc._hits(l, d.x, d.y)) { id = l.id; break; }
    }
    if (!id) id = sc.hitTest(d.x, d.y);
    return { id: id ? sc._topGroup(id) : null, doc: d };
  }
  /* An invisible 1 px anchor at the menu's place, for the popovers its items open (Transparency, Background colour). */
  function anchorAt(c, x, y) {
    var st = c.E.stage;
    if (!M.anchor || !M.anchor.isConnected) {
      M.anchor = document.createElement('span');
      M.anchor.className = 'sx-ctx-anchor';
      M.anchor.setAttribute('aria-hidden', 'true');
      st.appendChild(M.anchor);
    }
    var sr = st.getBoundingClientRect();
    M.anchor.style.left = Math.round(clamp(x - sr.left, 0, sr.width - 1)) + 'px';
    M.anchor.style.top = Math.round(clamp(y - sr.top, 0, sr.height - 1)) + 'px';
    return M.anchor;
  }
  function label(c, ids) {
    if (!ids.length) return 'Canvas';
    if (ids.length > 1) return ids.length + ' items';
    var l = c.L(ids[0]);
    return !l ? 'Item' : l.type === 'text' ? 'Text' : l.type === 'image' ? 'Photo' : l.type === 'group' ? 'Group' : l.type === 'path' ? 'Drawing' : l.type === 'svg' ? 'Graphic' : 'Shape';
  }
  function row(c, it, depth) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pk-menu-row' + (it.danger ? ' is-danger' : '') + (it.sub ? ' has-sub' : '');
    b.setAttribute('role', it.checked != null && !it.sub ? 'menuitemcheckbox' : 'menuitem');
    if (it.checked != null && !it.sub) b.setAttribute('aria-checked', String(!!it.checked));
    b.tabIndex = -1;
    if (it.disabled) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
    if (it.cmd) b.setAttribute('data-ctx-cmd', it.cmd);
    /* it.hint: one plain line under the name (Combine shapes, le-studio-combine.js, whose stylesheet lays it out) */
    if (it.hint) b.className += ' has-hint';
    b.innerHTML = c.ic(it.icon || 'info') + '<span>' + c.esc(it.label) + (it.hint ? '<small class="sx-ctx-hint">' + c.esc(it.hint) + '</small>' : '') + '</span>' + (it.sub ? c.ic('right', 'sx-ctx-chev') : it.kbd && !c.coarse() ? '<kbd>' + c.esc(it.kbd) + '</kbd>' : '');
    if (it.sub) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); }
    if (it.kbd) b.setAttribute('aria-keyshortcuts', it.kbd.replace(/ /g, '+').replace('Del', 'Delete'));
    b._it = it;
    b._depth = depth;
    return b;
  }
  function build(c, groups, depth) {
    var m = document.createElement('div');
    m.className = 'pk-pop sx-ctx';
    m.setAttribute('role', 'menu');
    m.tabIndex = -1;
    var list = document.createElement('div');
    list.className = 'pk-menu';
    list.setAttribute('role', 'none');
    groups.forEach(function (g, gi) {
      if (gi) { var hr = document.createElement('hr'); hr.className = 'pk-menu-sep'; hr.setAttribute('role', 'separator'); list.appendChild(hr); }
      g.items.forEach(function (it) { list.appendChild(row(c, it, depth)); });
    });
    m.appendChild(list);
    m.addEventListener('click', function (e) { var b = e.target.closest('.pk-menu-row'); if (b && !b.disabled && !(e.detail && liftClick())) activate(b, e); });
    m.addEventListener('pointerover', function (e) {
      var b = e.target.closest('.pk-menu-row');
      if (!b || e.pointerType === 'touch') return;
      clearTimeout(M.hoverT);
      if (!b.disabled) try { b.focus({ preventScroll: true }); } catch (err) {}
      M.hoverT = setTimeout(function () {
        if (!M.el) return;
        closeSubs(b._depth + 1);
        if (b._it.sub && !b.disabled) openSub(b, false);
      }, b._it.sub ? 90 : 160);
    });
    m.addEventListener('keydown', onKey);
    return m;
  }
  function items(menu) { return [].slice.call(menu.querySelectorAll('.pk-menu-row:not([disabled])')); }
  /* Keeps the menu inside the window: flips left or up at the edges, then clamps; scrolls inside when taller than the window. */
  function place(m, x, y, flipFrom) {
    var vw = innerWidth, vh = innerHeight, w = m.offsetWidth, h = m.offsetHeight;
    var left = x, top = y;
    if (left + w > vw - 8) left = flipFrom != null ? flipFrom - w : x - w;
    left = clamp(left, 8, Math.max(8, vw - w - 8));
    if (top + h > vh - 8) top = flipFrom != null ? vh - h - 8 : (y - h >= 8 ? y - h : vh - h - 8);
    top = clamp(top, 8, Math.max(8, vh - h - 8));
    m.style.left = Math.round(left) + 'px';
    m.style.top = Math.round(top) + 'px';
    m.style.setProperty('--pk-origin', (top < y ? 'bottom ' : 'top ') + (left < x ? 'right' : 'left'));
    var more = function () { m.classList.toggle('is-more', m.scrollTop + m.clientHeight < m.scrollHeight - 2); };
    more();
    if (!m._moreOn) { m._moreOn = true; m.addEventListener('scroll', more, { passive: true }); }
  }
  function show(m) {
    document.body.appendChild(m);
    requestAnimationFrame(function () { m.classList.add('is-on'); });
  }
  function openSub(b, focusFirst) {
    var c = C();
    closeSubs(b._depth + 1);
    var sm = build(c, [{ items: b._it.sub }], b._depth + 1);
    sm.classList.add('is-sub');
    sm.setAttribute('aria-label', b._it.label);
    var id = 'sx-ctx-sub-' + (b._depth + 1);
    sm.id = id;
    b.setAttribute('aria-controls', id);
    b.setAttribute('aria-expanded', 'true');
    sm._parentRow = b;
    show(sm);
    var r = b.getBoundingClientRect();
    place(sm, r.right - 2, r.top - 4, r.left + 2);
    M.subs[b._depth] = sm;
    if (focusFirst) { var f = items(sm)[0]; if (f) f.focus({ preventScroll: true }); }
  }
  function closeSubs(depth) {
    for (var i = M.subs.length - 1; i >= depth - 1 && i >= 0; i--) {
      var s = M.subs[i];
      if (!s) continue;
      if (s._parentRow) s._parentRow.setAttribute('aria-expanded', 'false');
      s.remove();
      M.subs[i] = null;
    }
    M.subs.length = Math.max(0, Math.min(M.subs.length, depth - 1));
  }
  function close(refocus) {
    clearTimeout(M.hoverT);
    closeSubs(1);
    if (M.sheet) { var s = M.sheet; M.sheet = null; try { s.close(); } catch (e) {} }
    if (M.el) {
      var m = M.el;
      M.el = null;
      m.classList.remove('is-on');
      setTimeout(function () { m.remove(); }, 120);
    }
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', onWinClose);
    window.removeEventListener('blur', onWinClose);
    var st = C() && C().E.stage;
    if (st) st.removeEventListener('wheel', onWinClose);
    if (refocus && M.opener && M.opener.isConnected) try { M.opener.focus({ preventScroll: true }); } catch (e) {}
  }
  function onOutside(e) {
    if ((M.el && M.el.contains(e.target)) || M.subs.some(function (s) { return s && s.contains(e.target); })) return;
    close(false);
  }
  function onWinClose() { close(false); }
  function activate(b, e) {
    var it = b._it;
    if (it.sub) { openSub(b, true); return; }
    var c = C();
    var anchor = M.anchorEl;
    close(!it.pop);
    run(c, it, anchor, e);
  }
  function run(c, it, anchor, e) {
    if (!it.cmd) return;
    var name = it.cmd.split(':')[0];
    if (name === 'paste') { paste(c, M.at); M.at = null; return; }
    if (name === 'alignMenu') name = null;   /* the right-click menu shows Align as a submenu */
    M.at = null;
    if (name) c.cmd(it.cmd, anchor, e);
  }
  var typeBuf = '', typeT = 0;
  function onKey(e) {
    var menu = e.currentTarget;
    var list = items(menu);
    var cur = document.activeElement;
    var i = list.indexOf(cur);
    var k = e.key;
    var depth = menu.classList.contains('is-sub') ? (menu._parentRow._depth + 1) : 0;
    e.stopPropagation();   /* the studio's single-letter shortcuts (T adds text) must not see type-ahead */
    if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
      e.preventDefault();
      var j = k === 'Home' ? 0 : k === 'End' ? list.length - 1 : (i + (k === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      if (i < 0 && k === 'ArrowUp') j = list.length - 1;
      if (list[j]) list[j].focus({ preventScroll: true });
      closeSubs(depth + 1);
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      if (cur && cur._it && cur._it.sub) openSub(cur, true);
    } else if (k === 'ArrowLeft' || (k === 'Escape' && depth > 0)) {
      e.preventDefault(); e.stopPropagation();
      if (depth > 0) { var pr = menu._parentRow; closeSubs(depth); if (pr) pr.focus({ preventScroll: true }); }
    } else if (k === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      close(true);
    } else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      if (cur && cur.classList.contains('pk-menu-row') && !cur.disabled) activate(cur, e);
    } else if (k === 'Tab') {
      e.preventDefault();
      close(true);
    } else if (k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      /* type-ahead: the next item whose name starts with the letters typed */
      clearTimeout(typeT);
      typeBuf += k.toLowerCase();
      typeT = setTimeout(function () { typeBuf = ''; }, 600);
      var start = typeBuf.length === 1 ? i + 1 : Math.max(0, i);
      for (var n = 0; n < list.length; n++) {
        var b = list[(start + n) % list.length];
        if (b.textContent.trim().toLowerCase().indexOf(typeBuf) === 0) { b.focus({ preventScroll: true }); break; }
      }
    }
  }

  /* Opens the menu for what is selected (or the canvas) at client point (x, y). o: { keyboard, touch, at (doc point) } */
  function open(c, x, y, o) {
    o = o || {};
    close(false);
    if (c.closePop) c.closePop({ keepFocus: true });
    addIcons(c);
    var ids = c.sel();
    var groups = c.actions ? c.actions(ids) : [];
    if (!groups.length) return;
    /* On the empty canvas: animate the whole page (le-studio-animate.js). */
    groups.forEach(function (g) { if (!ids.length && g.id === 'page') g.items.push({ cmd: 'animate', icon: 'animate', label: 'Animate page…' }); });
    /* Several things selected: Combine shapes (le-studio-combine.js, loaded by then), listed after Arrange. */
    var comb = ids.length > 1 && P._combineActions ? P._combineActions(c, ids) : null;
    if (comb) {
      var after = -1;
      groups.forEach(function (g, i) { if (g.id === 'arrange') after = i; });
      groups.splice(after < 0 ? groups.length : after + 1, 0, comb);
    }
    M.at = ids.length ? null : (o.at || null);
    M.opener = o.keyboard ? (document.activeElement && document.activeElement !== document.body ? document.activeElement : c.scene.el) : c.scene.el;
    M.anchorEl = anchorAt(c, x, y);
    M.openedAt = now();
    M.selKey = (c.sel() || []).join(',');
    var name = label(c, ids);
    if (c.isPhone()) { openSheet(c, groups, name); return; }
    var m = build(c, groups, 0);
    m.id = 'sx-ctx';
    m.setAttribute('aria-label', name + ' actions');
    if (o.touch) m.classList.add('is-touch');
    show(m);
    place(m, x + 2, y + 2);
    M.el = m;
    var first = items(m)[0];
    if (first) try { first.focus({ preventScroll: true }); } catch (e) {}
    setTimeout(function () {
      if (M.el !== m) return;
      document.addEventListener('pointerdown', onOutside, true);
      window.addEventListener('resize', onWinClose);
      window.addEventListener('blur', onWinClose);
      c.E.stage.addEventListener('wheel', onWinClose, { passive: true });
    }, 0);
  }
  /* Phone: a bottom sheet with every action in place (submenus become short labelled runs of rows). */
  function openSheet(c, groups, name) {
    var host = document.createElement('div');
    host.className = 'sx-ctx-sheet';
    host.setAttribute('role', 'menu');
    host.setAttribute('aria-label', name + ' actions');
    groups.forEach(function (g, gi) {
      if (gi) { var hr = document.createElement('hr'); hr.className = 'pk-menu-sep'; host.appendChild(hr); }
      g.items.forEach(function (it) {
        if (it.sub) {
          var hd = document.createElement('div');
          hd.className = 'sx-ctx-h';
          hd.textContent = it.label;
          host.appendChild(hd);
          var wrap = document.createElement('div');
          wrap.className = 'sx-ctx-run';
          it.sub.forEach(function (s) { wrap.appendChild(row(c, s, 0)); });
          host.appendChild(wrap);
        } else host.appendChild(row(c, it, 0));
      });
    });
    host.querySelectorAll('.pk-menu-row').forEach(function (b) { b.tabIndex = 0; });
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.pk-menu-row');
      if (!b || b.disabled || liftClick()) return;
      var it = b._it;
      var anchor = M.anchorEl;
      close(false);
      run(c, it, anchor, e);
    });
    if (LE && LE.pk && LE.pk.sheet) M.sheet = LE.pk.sheet(host, { title: name, detent: 'half', onClose: function () { M.sheet = null; } });
  }

  /* Entry point for the stub in le-studio-lazy.js (right-click) and the keys below. */
  CMDS.ctxMenu = function (c, arg, el, e) {
    c = c || C();
    if (!c || !c.S.project) return;
    if (c.S.tool && c.S.tool !== 'select') return;
    if (now() - M.openedAt < 450 && (M.el || M.sheet)) return;   /* one press, one menu (a long press also fires contextmenu on Android) */
    /* A long press on the canvas, reported by the scene when the finger has lifted (le-objects.js, 'menu'): the scene has
       already selected what was pressed. A locked thing is not the scene's to select: its menu is the way to unlock it. */
    if (e && e.press) {
      if (c.S.editing || M.el || M.sheet) return;
      var pm = e.press, ph = hitAt(c, pm.x, pm.y);
      if (ph.id && !c.sel().length) c.scene.select([ph.id]);
      M.liftAt = now();   /* the finger has only just lifted: its own click is not a choice */
      /* ... nor a tap on the sheet's backdrop: the click that some browsers send after a long touch is swallowed once */
      var eat = function (ev) { window.removeEventListener('click', eat, true); if (liftClick()) { ev.stopPropagation(); ev.preventDefault(); } };
      window.addEventListener('click', eat, true);
      setTimeout(function () { window.removeEventListener('click', eat, true); }, 420);
      open(c, pm.x, pm.y, { touch: true, at: ph.doc });
      return;
    }
    var pointer = e && e.type === 'contextmenu' && (e.button === 2 || e.pointerType === 'touch' || e.pointerType === 'mouse' || e.pointerType === 'pen') && (e.clientX || e.clientY);
    if (pointer && e.target && e.target.closest && e.target.closest('#sx-mini')) { open(c, e.clientX, e.clientY, {}); return; }   /* the mini bar: its selection */
    if (pointer) {
      var hit = hitAt(c, e.clientX, e.clientY);
      var ids = c.sel();
      if (hit.id && ids.indexOf(hit.id) < 0) c.scene.select([hit.id]);
      else if (!hit.id && ids.length) c.scene.select([]);
      open(c, e.clientX, e.clientY, { at: hit.doc, touch: e.pointerType === 'touch' });
      return;
    }
    openForKeys(c);
  };
  function openForKeys(c) {
    var ids = c.sel();
    var sr = c.E.stage.getBoundingClientRect();
    var x = sr.left + sr.width / 2, y = sr.top + sr.height / 3;
    if (ids.length) {
      var r = null;
      ids.forEach(function (id) { var q = c.scene.screenRect(id); if (!q) return; r = r ? { left: Math.min(r.left, q.left), top: Math.min(r.top, q.top), right: Math.max(r.right, q.right), bottom: Math.max(r.bottom, q.bottom) } : { left: q.left, top: q.top, right: q.right, bottom: q.bottom }; });
      if (r) { x = clamp((r.left + r.right) / 2, sr.left + 8, sr.right - 8); y = clamp((r.top + r.bottom) / 2, sr.top + 8, sr.bottom - 8); }
    }
    var d = c.scene._cssToDoc(x - c.scene.el.getBoundingClientRect().left, y - c.scene.el.getBoundingClientRect().top);
    open(c, x, y, { keyboard: true, at: d });
  }

  /* Long press on touch (iOS Safari fires no contextmenu): the scene times the press, lifts the thing, and reports 'menu'
     when the finger comes up without having moved (le-studio-lazy.js passes it to ctxMenu). The menu used to open under
     the finger that was still down, and a sheet that slides under a finger can take its lift away from the canvas. */
  function liftClick() { return now() - (M.liftAt || 0) < 400; }
  /* ================================================================ "Change all" suggestion */
  var RA = { snap: null, timer: 0, touched: {}, seen: {}, pill: null, hideT: 0, held: 0, last: 0, first: 0 };
  try { (JSON.parse(sessionStorage.getItem('le-ra-seen') || '[]') || []).forEach(function (k) { RA.seen[k] = 1; }); } catch (e) {}
  function kit() { return P._replaceKit; }
  function norm(v) {
    if (typeof v !== 'string') return null;
    var s = v.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    if (/^#[0-9a-f]{8}$/.test(s)) s = s.slice(0, 7);
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    var k = kit();
    try { return k && k.hex6 ? String(k.hex6(v)).toLowerCase() : null; } catch (e) { return null; }
  }
  /* The colours a person sets from the toolbar: text colour, a shape's solid fill, outline, border, an icon or ink colour. */
  function roles(l) {
    var r = {};
    if (l.type === 'text') { if (!(l.fill && typeof l.fill === 'object' && l.fill.colors)) r.text = norm(l.color); }
    else if (l.type === 'shape') { if (l.fill && typeof l.fill === 'object' && l.fill.type === 'solid') r.fill = norm(l.fill.color); else if (typeof l.fill === 'string') r.fill = norm(l.fill); }
    else if ((l.type === 'svg' || l.type === 'path') && typeof l.color === 'string') r.icon = norm(l.color);
    if (l.stroke && l.stroke.width && l.stroke.color) r.stroke = norm(l.stroke.color);
    if (l.border && l.border.width && l.border.color) r.border = norm(l.border.color);
    return r;
  }
  function snapshot(c) {
    var out = {};
    c.scene.layers().forEach(function (l) { out[l.id] = { font: l.type === 'text' ? l.font : null, roles: roles(l) }; });
    return out;
  }
  function hasColor(l, col) { var r = roles(l); return Object.keys(r).some(function (k) { return r[k] === col; }); }
  function swapLayer(l, from, to) {
    var sw = function (v) { return norm(v) === from ? to : v; };
    var r = roles(l);
    if (r.text === from) l.color = sw(l.color);
    if (r.fill === from) { if (typeof l.fill === 'string') l.fill = to; else l.fill = Object.assign({}, l.fill, { color: to }); }
    if (r.icon === from) l.color = to;
    if (r.stroke === from) l.stroke = Object.assign({}, l.stroke, { color: to });
    if (r.border === from) l.border = Object.assign({}, l.border, { color: to });
  }
  /* Every other layer, on every page, that still uses the old value (locked ones are left alone). */
  function others(c, pair, skip) {
    var p = c.S.project, n = 0, elsewhere = 0;
    function test(l) {
      if (!l || skip[l.id] || l.locked) return false;
      return pair.kind === 'font' ? (l.type === 'text' && l.font === pair.from) : hasColor(l, pair.from);
    }
    c.scene.layers().forEach(function (l) { if (test(l)) n++; });
    if (p) p.pages.forEach(function (pg, i) { if (i !== p.activePage && pg) (pg.layers || []).forEach(function (l) { if (test(l)) { n++; elsewhere++; } }); });
    return { n: n, elsewhere: elsewhere };
  }
  function busy(c) {
    var S = c.S;
    /* an open popover (the colour picker, a slider) is a choice still being made: wait until it closes */
    return S.pointer || RA.held || S.silent || S.preview || S.editing || (S.tool && S.tool !== 'select') || (c.E.pop && !c.E.pop.hidden);
  }
  /* Settles 700 ms after the last change, but never waits more than 2 s for a quiet moment (redraws that touch the document,
     a font arriving, must not starve it). */
  function schedule(c, ms) {
    if (RA.timer) return;
    RA.timer = setTimeout(function () { RA.timer = 0; check(c); }, ms || 700);
  }
  function check(c) {
    if (!RA.snap) { RA.snap = snapshot(c); return; }
    var quiet = now() - RA.last;
    if (busy(c)) { schedule(c, 400); return; }
    if (quiet < 650 && now() - RA.first < 2000) { schedule(c, 700 - quiet); return; }
    RA.first = 0;
    var before = RA.snap, after = snapshot(c);
    RA.snap = after;
    var touched = RA.touched;
    RA.touched = {};
    var h = c.scene._hist;
    if (h && h.redo && h.redo.length) return;   /* an undo or redo, not a new choice */
    var pairs = {}, changed = {};
    Object.keys(after).forEach(function (id) {
      var a = before[id], b = after[id];
      if (!a || !touched[id]) return;
      if (a.font && b.font && a.font !== b.font) { var k = 'font|' + a.font + '|' + b.font; (pairs[k] = pairs[k] || { kind: 'font', from: a.font, to: b.font, ids: {} }).ids[id] = 1; changed[id] = 1; }
      Object.keys(b.roles).forEach(function (r) {
        var x = a.roles[r], y = b.roles[r];
        if (x && y && x !== y) { var kk = 'colour|' + x + '|' + y; (pairs[kk] = pairs[kk] || { kind: 'colour', from: x, to: y, ids: {} }).ids[id] = 1; changed[id] = 1; }
      });
    });
    /* Still choosing: the pill on screen offered A → B and the same item went on to C. Offer A → C instead (or go away if it
       went back to A). */
    var cur = RA.current && RA.pill && !RA.pill.hidden ? RA.current : null;
    if (cur) {
      Object.keys(pairs).forEach(function (k) {
        var pr = pairs[k];
        if (pr.kind !== cur.kind || pr.from !== cur.to || !Object.keys(pr.ids).some(function (id) { return cur.ids[id]; })) return;
        delete pairs[k];
        hidePill();
        if (pr.to === cur.from) return;
        var nk = pr.kind + '|' + cur.from + '|' + pr.to;
        pairs[nk] = { kind: pr.kind, from: cur.from, to: pr.to, ids: Object.assign({}, cur.ids, pr.ids) };
      });
      Object.keys(cur.skip || {}).forEach(function (id) { changed[id] = 1; });
    }
    var keys = Object.keys(pairs).filter(function (k) { return !RA.seen[k]; });
    for (var i = 0; i < keys.length; i++) {
      var pair = pairs[keys[i]];
      var o = others(c, pair, changed);
      if (!o.n) continue;
      pair.key = keys[i];
      pair.n = o.n;
      pair.elsewhere = o.elsewhere;
      pair.skip = changed;
      suggest(c, pair);
      return;
    }
  }
  function remember(k) {
    RA.seen[k] = 1;
    try { sessionStorage.setItem('le-ra-seen', JSON.stringify(Object.keys(RA.seen).slice(-200))); } catch (e) {}
  }
  function hidePill() {
    clearTimeout(RA.hideT);
    var p = RA.pill;
    if (!p || p.hidden) return;
    p.classList.remove('is-on');
    if (RA.clear) RA.clear([]);
    setTimeout(function () { if (!p.classList.contains('is-on')) p.hidden = true; }, 200);
  }
  function suggest(c, pair) {
    remember(pair.key);
    RA.current = pair;
    var p = RA.pill;
    if (!p || !p.isConnected) {
      p = RA.pill = document.createElement('div');
      p.className = 'sx-ra';
      p.id = 'sx-ra';
      p.setAttribute('role', 'status');
      p.setAttribute('aria-live', 'polite');
      p.hidden = true;
      c.E.stage.appendChild(p);
    }
    var many = pair.n === 1 ? '' : 'all ';
    var noun = pair.kind === 'font' ? (pair.n === 1 ? 'text' : 'texts') : (pair.n === 1 ? 'item' : 'items');
    var where = pair.elsewhere ? ' on all pages' : '';
    var what = function (v) { return pair.kind === 'font' ? '‘' + c.esc(v) + '’' : '<i class="sx-ra-sw" style="background:' + c.esc(v) + '"></i>' + c.esc(v.toUpperCase()); };
    p.innerHTML = '<span class="sx-ra-msg">Change ' + many + pair.n + ' other ' + what(pair.from) + ' ' + noun + where + ' to ' + what(pair.to) + '?</span>' +
      '<button type="button" class="sx-ra-go">Change all</button>' +
      '<button type="button" class="sx-ra-x has-label" aria-label="Dismiss" title="Dismiss">' + c.ic('x') + '<span>Dismiss</span></button>';
    p.querySelector('.sx-ra-go').onclick = function () { hidePill(); applyPair(c, pair); };
    p.querySelector('.sx-ra-x').onclick = function () { hidePill(); };
    p.hidden = false;
    requestAnimationFrame(function () { p.classList.add('is-on'); });
    /* the selection's handles keep out from under it (scene.keepClear) */
    RA.clear = function (list) { if (c.scene.keepClear) c.scene.keepClear('change-all', list); };
    var sr = c.E.sceneEl.getBoundingClientRect();
    RA.clear([{ x: p.offsetLeft - (sr.left - c.E.stage.getBoundingClientRect().left), y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight }]);
    clearTimeout(RA.hideT);
    RA.hideT = setTimeout(hidePill, 12000);
    p.onpointerenter = function () { clearTimeout(RA.hideT); };
    p.onpointerleave = function () { clearTimeout(RA.hideT); RA.hideT = setTimeout(hidePill, 6000); };
  }
  function applyPair(c, pair) {
    var k = kit();
    var keep = c.sel();
    var count = 0;
    function transform(d) {
      var x = JSON.parse(JSON.stringify(d)), touched = false;
      (x.layers || []).forEach(function (l) {
        if (pair.skip[l.id] || l.locked) return;
        if (pair.kind === 'font') { if (l.type === 'text' && l.font === pair.from) { l.font = pair.to; touched = true; count++; } }
        else if (hasColor(l, pair.from)) { swapLayer(l, pair.from, pair.to); touched = true; count++; }
      });
      return touched ? x : null;
    }
    if (pair.kind === 'font' && LE.fonts && LE.fonts.load) try { LE.fonts.load(pair.to, 400, false).catch(function () {}); } catch (e) {}
    if (k && k.applyAcross) k.applyAcross(c, transform, pair.kind === 'font' ? 'font' : 'color');
    else { var nd = transform(c.doc()); if (nd) c.replaceDoc(nd, true); }
    if (keep.length) c.scene.select(keep.filter(function (id) { return !!c.L(id); }));
    RA.snap = snapshot(c);
    var what = pair.kind === 'font' ? pair.to : pair.to.toUpperCase();
    c.toast('Changed ' + count + ' ' + (pair.kind === 'font' ? (count === 1 ? 'text' : 'texts') : (count === 1 ? 'item' : 'items')) + ' to ' + what, { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
  }

  /* Layers the snapshot has not seen yet (just added, or added while a choice was in progress) start from what they are now. */
  function adopt(c) {
    var cur = snapshot(c);
    Object.keys(cur).forEach(function (id) { if (!RA.snap[id]) RA.snap[id] = cur[id]; });
  }
  hook('select', function (c) {
    if (RA.snap) adopt(c);
    /* a menu opened for one selection never outlives it (another page, a new design, a click elsewhere) */
    if ((M.el || M.sheet) && now() - (M.openedAt || 0) > 150 && (c.sel() || []).join(',') !== M.selKey) close(false);
  });
  hook('change', function (c) {
    if (!RA.snap) { RA.snap = snapshot(c); return; }
    adopt(c);
    c.sel().forEach(function (id) { RA.touched[id] = 1; });
    RA.last = now();
    if (!RA.first) RA.first = RA.last;
    schedule(c, 700);
  });
  hook('page', function (c) { if (M.el || M.sheet) close(false); clearTimeout(RA.timer); RA.timer = 0; RA.first = 0; RA.touched = {}; RA.snap = snapshot(c); hidePill(); });
  /* a held pointer anywhere (a colour picker's field, a slider) waits for the release */
  window.addEventListener('pointerdown', function () { RA.held = 1; }, true);
  window.addEventListener('pointerup', function () { RA.held = 0; }, true);
  window.addEventListener('pointercancel', function () { RA.held = 0; }, true);

  /* ================================================================ keys */
  hook('key', function (c, e) {
    var mod = e.ctrlKey || e.metaKey;
    var k = e.key;
    if (!c.S.project) return;
    if ((k === 'F10' && e.shiftKey && !mod) || k === 'ContextMenu') {
      var t = e.target;
      if (t && t.closest && t.closest('#sx-panel, #sx-head, #sx-rail, .sx-pop, #sx-tool')) return;   /* their own controls */
      e.preventDefault();
      M.openedAt = 0;
      openForKeys(c);
      M.openedAt = now();
      return true;
    }
    if (mod && !e.altKey && !e.shiftKey && (k === 'a' || k === 'A')) { e.preventDefault(); selectAll(c); return true; }
    if (mod && !e.altKey && (k === 'x' || k === 'X') && c.sel().length) { e.preventDefault(); CMDS.cut(c); return true; }
  });

  function init(c) {
    if (!c || init.done) return;
    init.done = true;
    addIcons(c);
    RA.snap = snapshot(c);
  }
  hook('init', init);
  hook('ready', function (c) { init(c || C()); });
  if (C() && C().scene) init(C());

  window.LEStudioCtxMenu = { open: function (x, y, o) { var c = C(); if (c) open(c, x, y, o); }, close: close, isOpen: function () { return !!(M.el || M.sheet); }, _ra: RA };
})();
