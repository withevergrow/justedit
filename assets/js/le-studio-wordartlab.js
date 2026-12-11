/* JustEdit Design Studio: the Word art studio inside the editor (module "wordartlab", loaded by le-studio-lazy.js; docs/WORDART.md).
   - cmd wordArt            opens the Word art studio (le-wordart-studio.js) in the shared studio dialog (LE.lab, docs/STUDIO-LAB.md),
                            on the style used last; with a text layer selected it starts from that layer's words.
   - cmd wordArt:<style>    opens it on one style (rebus, water, brush, cutout, quote, shapefit, neon, block3d, foil, sticker).
   - cmd wordArt:edit       with a picture the studio made selected: reopens it with its settings and replaces it in place.
   - studio/?tool=word-art and ?tool=word-art-<style> open it from a link.
   - Elements › Word art: a tile per style; a tap opens the studio on it.
   "Add to design" puts the picture on the page as a photo layer with a clear background. The settings behind each picture are
   kept on this device (localStorage "le-wordart-layers", newest 150), so Edit word art reopens them; a design opened elsewhere
   still shows the picture. Nothing is uploaded: everything is drawn on this device. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.wordart || !window.LEWordArtStudio) return;
  var W = LE.wordart, KEY = 'le-wordart-layers';

  function specs() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function remember(id, spec) {
    if (!id || !spec) return;
    var m = specs();
    m[id] = { d: spec, t: Date.now() };
    Object.keys(m).sort(function (a, b) { return m[b].t - m[a].t; }).slice(150).forEach(function (k) { delete m[k]; });
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* storage full: the picture is still on the page */ }
    if (P._wordartIds) P._wordartIds(m);
  }
  function fileOf(canvas, name) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { if (b) resolve(new File([b], String(name || 'Word art').replace(/[^\w -]+/g, '').trim().slice(0, 60) + '.png', { type: 'image/png' })); else reject(new Error('That picture could not be made.')); }, 'image/png');
    });
  }
  /* the picture on the page: a new photo layer, or the selected one replaced in place (same position and width, its new shape) */
  function place(c, canvas, meta, replaceId) {
    return fileOf(canvas, meta.name).then(function (file) {
      var old = replaceId ? c.L(replaceId) : null;
      if (old && old.type === 'image') {
        var h = Math.max(1, Math.round(old.w * canvas.height / canvas.width));
        c.scene.select([old.id]);
        c.scene.update(old.id, { h: h, y: Math.round(old.y + (old.h - h) / 2) });
        return c.replaceImage(file).then(function (m) { return m ? old.id : null; });
      }
      /* the new layer is the one that was not there before (a photo that could not be kept adds nothing: that is a failure,
         not the picture that happened to be selected) */
      var had = {};
      (c.scene && c.scene.layers ? c.scene.layers() : []).forEach(function (l) { had[l.id] = 1; });
      var first = !(c.S && c.S.project);
      return Promise.resolve(c.addFiles([file])).then(function () {
        var l = c.one && c.one();
        if (l && l.type === 'image' && (first || !had[l.id])) return l.id;
        var fresh = (c.scene && c.scene.layers ? c.scene.layers() : []).filter(function (x) { return x.type === 'image' && !had[x.id]; });
        return fresh.length ? fresh[fresh.length - 1].id : null;
      });
    }).then(function (id) { if (id) remember(id, meta.spec); return id; });
  }
  /* photos already in the design, offered by the Photo in text style */
  function designPhotos(c) {
    var out = [];
    try {
      Object.keys(c.mem || {}).forEach(function (k) {
        var m = c.mem[k];
        if (!m || !m.canvas || out.length >= 8) return;
        var t = W.canvas(96, 96);
        W.cover(t.getContext('2d'), m.canvas, 0, 0, 96, 96);
        out.push({ name: String((m.meta && m.meta.name) || 'Photo').replace(/\.[^.]+$/, ''), thumb: t.toDataURL('image/jpeg', 0.7), load: function () { return m.canvas; } });
      });
    } catch (e) { /* a photo that cannot be read is simply not offered */ }
    return out;
  }

  /* after Add on a phone: the picture is selected and in view, not under the Elements sheet it was opened from */
  function shown(c, id) {
    try {
      if (c.scene && c.scene.select && !(c.one && c.one() && c.one().id === id)) c.scene.select([id]);
      if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches && c.S && c.S.panel === 'elements' && !c.S.pinned && c.closePanel) c.closePanel();
    } catch (e) { /* the picture is on the page either way */ }
  }
  var live = null;
  /* the words of a selected text layer, so "Word art" on a heading starts from that heading */
  function selectedWords(c) {
    try { var l = c.one && c.one(); return l && l.type === 'text' && typeof l.text === 'string' ? l.text.replace(/\r/g, '').trim().slice(0, 600) : ''; } catch (e) { return ''; }
  }
  function open(c, o) {
    o = o || {};
    var hadDesign = !!(c.S && c.S.project);
    if (!LE.lab) { c.toast('The Word art studio did not load. Check your connection and try again.'); return null; }
    var addLabel = o.replace ? 'Replace' : 'Add to design';
    var rebus = o.style === 'rebus' || (o.initial && o.initial.style === 'rebus');
    var shell = LE.lab.open(c, {
      title: rebus ? 'Rebus <em>designer</em>' : o.replace ? 'Edit <em>word art</em>' : 'Word art <em>studio</em>',
      sub: rebus ? 'Start with a template, then change the words, type and pictures.' : 'Type your words, pick a style, then add it to your design.',
      cls: 'sxwa-card', libLabel: 'Library', inspLabel: 'Settings', startTab: rebus && !o.replace ? 'library' : 'settings',
      actions: [{ label: 'Download picture', icon: 'download' }],
      primary: { label: addLabel, icon: 'plus', run: function () { if (live) live.add(); } }
    });
    if (rebus && !o.replace && window.matchMedia('(min-width: 761px) and (max-width: 900px)').matches) shell.openLib(true);
    if (live && live.destroy) live.destroy();
    live = window.LEWordArtStudio.mount(shell, {
      style: o.style || null, initial: o.initial || null, addLabel: addLabel, words: o.replace ? '' : selectedWords(c),
      designPhotos: function () { return designPhotos(c); },
      /* the promise goes back to the studio: it keeps "Adding" on the button until the picture is on the page, and says so
         on the stage, with Try again, when it could not be added */
      onAdd: function (canvas, meta) {
        return place(c, canvas, meta, o.replace).then(function (id) {
          if (!id) throw new Error('That could not be added. Try again.');
          c.closeModal();
          shown(c, id);
          c.toast(o.replace ? 'Word art replaced' : hadDesign ? 'Word art added. Edit word art changes it any time.' : 'Your word art is ready to edit');
          return id;
        }, function (err) { throw new Error((err && typeof err.message === 'string' && err.message) || 'That could not be added. Try again.'); });
      }
    });
    if (!live) shell.insp.innerHTML = '<p class="sx-note">The Word art studio did not load. Check your connection and try again.</p>';
    var mine = live;
    var prev = c.S && c.S.onModalClose;
    if (c.S) c.S.onModalClose = function () { if (mine && mine.destroy) mine.destroy(); if (live === mine) live = null; if (typeof prev === 'function') prev(); };
    return live;
  }
  CMDS.wordArt = function (c, arg) {
    if (arg === 'edit') {
      var l = c.one && c.one(), m = l ? specs()[l.id] : null;
      if (l && l.type === 'image' && m && m.d && W.info(m.d.style)) return open(c, { replace: l.id, initial: m.d });
      return open(c, {});
    }
    return open(c, arg && W.info(arg) ? { style: arg } : {});
  };

  /* ---------- Elements › Word art ---------- */
  function openCategory(c, host, opts) {
    opts = opts || {};
    var q = String(opts.q || '').toLowerCase().trim();
    var lead = c.h('<div class="sxwa-lead"><button type="button" class="btn btn-primary">Open the Word art studio</button><p>Type your words, pick a style, change its look, then add it to your design.</p></div>');
    lead.querySelector('button').onclick = function () { open(c, {}); };
    host.appendChild(lead);
    var list = W.catalog.filter(function (s) { return !q || (s.name + ' ' + s.desc + ' ' + s.words).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) { host.appendChild(c.h('<p class="sx-note">No word art style matches “' + c.esc(q) + '”. Try “brush”, “neon” or “gold”.</p>')); return; }
    var grid = c.h('<div class="sxwa-grid"></div>');
    list.forEach(function (s) {
      var b = c.h('<button type="button" class="sxwa-tile" aria-label="Open ' + c.esc(s.name) + '"><span class="sxwa-tile-pic" style="background:linear-gradient(135deg,' + s.tint[0] + ',' + s.tint[1] + ')"><img alt="" width="240" height="180" loading="lazy" decoding="async" src="' + c.esc(W.root + 'assets/photos/wordart/' + s.id + '.webp') + '"></span><b>' + c.esc(s.name) + '</b><small>' + c.esc(s.desc) + '</small></button>');
      b.querySelector('img').onerror = function () { this.remove(); };
      b.onclick = function () { open(c, { style: s.id }); };
      grid.appendChild(b);
    });
    host.appendChild(grid);
  }
  (LE.elementsCategories = LE.elementsCategories || []).push({ id: 'wordart', open: openCategory });

  P._wordartlab = { open: open, place: place, specs: specs, live: function () { return live; } };
})();
