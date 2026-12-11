/* JustEdit: the controls of Photo to art, shared by the tool pages (le-tool-art.js) and the Design Studio panel
   (le-studio-art.js). Style (small pictures made from the person's own photo), Strength, Detail, at most two
   controls that fit the style, Keep faces clearer, Shuffle and Reset. No engine code here: it asks LE.art
   (le-art.js) for the list of styles and a session for the pictures. Styles: assets/css/le-art.css (prefix art-).

   LE.artUI.mount(host, { group, value, cache, onChange(options, live) })
     -> { value(), set(options), thumbs(session), group(id), destroy() }
   onChange gets live = true while a slider moves and false when a choice is final. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var GROUPS = [['sketch', 'Sketch'], ['painting', 'Painting'], ['more', 'More styles']];
  var EXTRA = { line: 'Line thickness', brush: 'Brush size' };
  var COLOURS = [['full', 'Full colour'], ['soft', 'Soft'], ['bw', 'Black and white']];
  var PAPERS = [['white', 'White'], ['cream', 'Cream'], ['toned', 'Toned']];
  var uid = 0;
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function mount(host, x) {
    var A = LE.art, styles = A.styles(), byId = {}, id = 'art' + (++uid), thumbs = x.cache || {}, sess = null, dead = false;
    styles.forEach(function (s) { byId[s.id] = s; });
    var o = A.options(x.value || { style: firstOf(x.group || 'sketch') }), group = byId[o.style].group;
    function firstOf(g) { for (var i = 0; i < styles.length; i++) if (styles[i].group === g) return styles[i].id; return styles[0].id; }

    var root = el('<div class="art-ui">' +
      '<div class="art-tabs" role="tablist" aria-label="Kind of art">' + GROUPS.map(function (g) { return '<button type="button" role="tab" data-g="' + g[0] + '" id="' + id + '-t-' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div>' +
      '<div class="art-grid" role="group" aria-label="Style"></div>' +
      '<div class="art-ctl"></div>' +
      '<div class="art-row"><button type="button" class="art-btn" data-act="shuffle" title="Another version of the same style">Shuffle</button><button type="button" class="art-btn" data-act="reset" title="Back to how this style starts">Reset</button></div>' +
      '</div>');
    var tabs = root.querySelector('.art-tabs'), grid = root.querySelector('.art-grid'), ctl = root.querySelector('.art-ctl');
    host.appendChild(root);

    function emit(live) { if (x.onChange) x.onChange(A.options(o), !!live); }
    function drawTabs() { [].forEach.call(tabs.children, function (b) { var on = b.getAttribute('data-g') === group; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); }
    function paintThumb(cv, im) { cv.width = im.width; cv.height = im.height; cv.getContext('2d').putImageData(im, 0, 0); cv.parentNode.classList.add('has-pic'); }
    function drawGrid() {
      grid.innerHTML = '';
      styles.forEach(function (s) {
        if (s.group !== group) return;
        var b = el('<button type="button" class="art-style" data-style="' + s.id + '" aria-pressed="' + (s.id === o.style) + '"><span class="art-pic"><canvas width="8" height="8" aria-hidden="true"></canvas></span><span class="art-name">' + esc(s.name) + '</span></button>');
        grid.appendChild(b);
        if (thumbs[s.id]) paintThumb(b.querySelector('canvas'), thumbs[s.id]);
      });
      askThumbs();
    }
    function range(key, label, val) {
      var r = el('<label class="art-range"><span>' + label + '</span><input type="range" min="0" max="100" step="1" value="' + val + '" data-k="' + key + '"><output>' + val + '</output></label>');
      ctl.appendChild(r);
    }
    function seg(key, label, list, val) {
      var s = el('<div class="art-field"><span class="art-lab" id="' + id + '-' + key + '">' + label + '</span><div class="art-seg" role="group" aria-labelledby="' + id + '-' + key + '">' +
        list.map(function (it) { return '<button type="button" data-k="' + key + '" data-v="' + it[0] + '" aria-pressed="' + (it[0] === val) + '">' + it[1] + '</button>'; }).join('') + '</div></div>');
      ctl.appendChild(s);
    }
    function drawCtl() {
      var s = byId[o.style]; ctl.innerHTML = '';
      range('strength', 'Strength', o.strength); range('detail', 'Detail', o.detail);
      s.ctl.forEach(function (k) {
        if (EXTRA[k]) range(k, EXTRA[k], o[k]);
        else if (k === 'colour') seg('colour', 'Colour', COLOURS, o.colour);
        else if (k === 'paper') seg('paper', 'Paper', PAPERS, o.paper);
      });
      ctl.appendChild(el('<label class="art-check"><input type="checkbox" data-k="face"' + (o.face ? ' checked' : '') + '><span><b>Keep faces clearer</b><small>Finer marks on skin, so eyes and smiles stay readable</small></span></label>'));
    }
    function pick(styleId) {
      if (!byId[styleId]) return;
      o = A.options({ style: styleId, face: o.face, seed: o.seed }); group = byId[styleId].group;
      [].forEach.call(grid.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-style') === styleId ? 'true' : 'false'); });
      drawCtl(); emit(false);
    }
    function askThumbs() {
      if (!sess || dead) return;
      var ids = styles.filter(function (s) { return s.group === group && !thumbs[s.id]; }).map(function (s) { return s.id; });
      if (!ids.length) return;
      sess.thumbs(ids, 200, function (sid, im) {
        thumbs[sid] = im; if (dead) return;
        var b = grid.querySelector('[data-style="' + sid + '"] canvas'); if (b) paintThumb(b, im);
      });
    }
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      group = b.getAttribute('data-g'); drawTabs(); drawGrid();
      if (byId[o.style].group !== group) pick(firstOf(group));
    });
    tabs.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = GROUPS.map(function (g) { return g[0]; }).indexOf(group), n = (i + (e.key === 'ArrowRight' ? 1 : GROUPS.length - 1)) % GROUPS.length;
      e.preventDefault(); tabs.children[n].click(); tabs.children[n].focus();
    });
    grid.addEventListener('click', function (e) { var b = e.target.closest('[data-style]'); if (b) pick(b.getAttribute('data-style')); });
    ctl.addEventListener('input', function (e) {
      var t = e.target, k = t.getAttribute('data-k'); if (!k || t.type !== 'range') return;
      o[k] = +t.value; t.parentNode.querySelector('output').textContent = t.value; emit(true);
    });
    ctl.addEventListener('change', function (e) {
      var t = e.target, k = t.getAttribute('data-k'); if (!k) return;
      if (t.type === 'checkbox') o[k] = t.checked; else o[k] = +t.value;
      emit(false);
    });
    ctl.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]'); if (!b) return;
      var k = b.getAttribute('data-k'); o[k] = b.getAttribute('data-v');
      [].forEach.call(b.parentNode.children, function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
      emit(false);
    });
    root.querySelector('.art-row').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      if (b.getAttribute('data-act') === 'shuffle') { o.seed = (o.seed % 9973) + 1 + Math.floor(Math.random() * 40); emit(false); }
      else { o = A.options({ style: o.style }); drawCtl(); emit(false); }
    });
    drawTabs(); drawGrid(); drawCtl();
    return {
      el: root,
      value: function () { return A.options(o); },
      /* the small picture of a style, when the options are that style's own: a first picture to show at once */
      thumb: function () { return thumbs[o.style] && JSON.stringify(A.options(o)) === JSON.stringify(A.options({ style: o.style })) ? thumbs[o.style] : null; },
      set: function (v) { o = A.options(v); group = byId[o.style].group; drawTabs(); drawGrid(); drawCtl(); },
      group: function (g) { if (g && g !== group) { group = g; drawTabs(); drawGrid(); if (byId[o.style].group !== g) pick(firstOf(g)); } return group; },
      /* keep: the small pictures already made are of this same photo (x.cache), so only the missing ones are asked for */
      thumbs: function (s, keep) { sess = s; if (!keep) { Object.keys(thumbs).forEach(function (k) { delete thumbs[k]; }); [].forEach.call(grid.querySelectorAll('.has-pic'), function (p) { p.classList.remove('has-pic'); }); } askThumbs(); },
      destroy: function () { dead = true; sess = null; if (root.parentNode) root.parentNode.removeChild(root); }
    };
  }
  LE.artUI = { mount: mount, groups: GROUPS };
})();
