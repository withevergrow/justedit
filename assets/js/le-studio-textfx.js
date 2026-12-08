/* JustEdit studio: Poster type (Effects → a selected text) and "Put text behind subject". Loaded on demand (module
   "textfx" in le-studio-lazy.js) when the Effects panel draws a text layer, or for the textBehind command.

   Poster type edits layer.tfx (drawn by le-text-fx.js): a bend (flag, wave, arch, valley, bulge, rise), fit each line to
   the width (a stacked headline), a lean, a worn print texture, a repeated band with a separator, and echo copies. Every
   control is one undo step per gesture; the words stay live text.

   Put text behind subject: one tap. It copies the photo under the text, cuts the subject out of the copy with the studio's
   background remover (le-studio-cutout.js, on this device) and places the copy above the text, so the headline reads
   behind the person or product. The original photo is untouched; delete the copy to undo the look. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE) return;

  var WARPS = [['none', 'None'], ['flag', 'Flag'], ['wave', 'Wave'], ['arch', 'Arch'], ['valley', 'Valley'], ['bulge', 'Bulge'], ['rise', 'Rise']];
  var SEPS = [['  ◆  ', '◆'], ['  ●  ', '●'], ['  ★  ', '★'], ['  ✦  ', '✦'], ['  /  ', '/'], ['  —  ', '—'], ['   ', 'Space']];
  var BEND_HELP = { none: 'Straight words', flag: 'Ripples like a flag in the wind', wave: 'Goes up and down in waves', arch: 'Bows upward like a bridge', valley: 'Dips down in the middle', bulge: 'Swells tall in the middle', rise: 'Climbs from left to right' };

  /* Sample thumbnails: a bold condensed headline on a rich soft-drink-ad colour field, drawn once with the real renderer
     (LE.paintTextFx), so each tile shows exactly what the look does. Cached as data URLs for the session. */
  var TW = 216, TH = 144;   /* 3x a ~72x48 tile */
  var FONT = 'Impact, "Anton", "Bebas Neue", "Oswald", "Arial Narrow", "Arial Black", sans-serif';
  var PAL = {
    sun: ['#FFE259', '#FFA217', '#C2185B', '#FFFFFF'],      /* bg top, bg bottom, ink, glow */
    tang: ['#FF9A1F', '#E8430C', '#FFFFFF', '#FFE08A'],
    lime: ['#19C3A6', '#0A6E6A', '#F6FF6B', '#B8FFF0'],
    cola: ['#E5202E', '#8E0B16', '#FFFFFF', '#FF7A7A'],
    grape: ['#8E5BFF', '#3B1C8C', '#FFD84D', '#E2D4FF'],
    berry: ['#FF4F8B', '#9B1B5A', '#FFF3B0', '#FFC2D8']
  };
  var SAMPLES = {
    none: { pal: 'sun', text: 'FRESH' },
    flag: { pal: 'cola', text: 'FIZZ', tfx: { warp: { kind: 'flag', amount: 0.45, waves: 1.5, phase: 0 } } },
    wave: { pal: 'lime', text: 'WAVE', tfx: { warp: { kind: 'wave', amount: 0.5, waves: 1.5, phase: 0 } } },
    arch: { pal: 'tang', text: 'ZESTY', tfx: { warp: { kind: 'arch', amount: 0.6, waves: 1.5, phase: 0 } } },
    valley: { pal: 'grape', text: 'CHILL', tfx: { warp: { kind: 'valley', amount: 0.6, waves: 1.5, phase: 0 } } },
    bulge: { pal: 'berry', text: 'POP!', tfx: { warp: { kind: 'bulge', amount: 0.7, waves: 1.5, phase: 0 } } },
    rise: { pal: 'sun', text: 'RISE', tfx: { warp: { kind: 'rise', amount: 0.6, waves: 1.5, phase: 0 } } },
    stack: { pal: 'tang', text: 'BIG\nTASTE\nSUMMER SALE', tfx: { stack: true } },
    ring: { pal: 'lime', text: 'ICE COLD ★ FRESH ★ ', tfx: { ring: true }, ring: true },
    rough: { pal: 'cola', text: 'CLASSIC', tfx: { rough: { amount: 0.6, size: 0.8, seed: 7 } } },
    repeat: { pal: 'grape', text: 'GO', tfx: { repeat: { sep: '  ◆  ', rows: 3, gap: 0.05, offset: 0.5 } }, band: true },
    echo: { pal: 'berry', text: 'LOUD', tfx: { echo: { count: 3, dx: 0, dy: -0.22, outline: true, fade: true, color: '#FFFFFF' } } },
    skew: { pal: 'sun', text: 'FAST', tfx: { skew: -14 } }
  };
  var THUMBS = {};
  function drawBg(x, p) {
    var g = x.createLinearGradient(0, 0, TW * 0.4, TH);
    g.addColorStop(0, p[0]); g.addColorStop(1, p[1]);
    x.fillStyle = g; x.fillRect(0, 0, TW, TH);
    var r = x.createRadialGradient(TW * 0.3, TH * 0.25, 4, TW * 0.3, TH * 0.25, TW * 0.7);
    r.addColorStop(0, p[3] + '88'); r.addColorStop(1, p[3] + '00');
    x.fillStyle = r; x.fillRect(0, 0, TW, TH);
    x.save(); x.globalAlpha = 0.09; x.fillStyle = '#FFFFFF';   /* sunburst rays, a classic ad backdrop */
    for (var i = 0; i < 12; i++) { x.beginPath(); x.moveTo(TW / 2, TH * 1.1); var a0 = Math.PI + i * Math.PI / 12, a1 = a0 + Math.PI / 24; x.lineTo(TW / 2 + Math.cos(a0) * TW, TH * 1.1 + Math.sin(a0) * TW); x.lineTo(TW / 2 + Math.cos(a1) * TW, TH * 1.1 + Math.sin(a1) * TW); x.fill(); }
    x.restore();
  }
  function thumb(id) {
    if (THUMBS[id]) return THUMBS[id];
    var sp = SAMPLES[id], url = '';
    try {
      var cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
      var x = cv.getContext('2d'), p = PAL[sp.pal];
      drawBg(x, p);
      var size = sp.ring ? 19 : sp.band ? 30 : sp.tfx && sp.tfx.echo ? 48 : 56, lh = 1.05;
      var w = sp.ring ? 136 : sp.band ? TW : 176, h = sp.ring ? 136 : sp.band ? TH : size * lh;
      var layer = { id: 'thumb-' + id, text: sp.text, font: 'Impact', weight: 900, size: size, lineHeight: lh, align: 'center', w: w, h: h, tfx: sp.tfx || null,
        color: p[2], stroke: sp.ring || sp.band ? null : { width: 2.5, color: 'rgba(0,0,0,.18)' } };
      if (sp.tfx && sp.tfx.stack && LE.textFx && LE.textFx.stackHeight) layer.h = h = Math.min(TH - 16, LE.textFx.stackHeight(layer, FONT));
      x.save();
      x.translate((TW - w) / 2, (TH - h) / 2 + (sp.tfx && sp.tfx.echo ? size * 0.32 : 0));
      x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowOffsetY = 3; x.shadowBlur = 6;
      if (LE.paintTextFx) LE.paintTextFx(null, x, layer, sp.text, p[2], sp.band ? 1 : 0.5, FONT);
      x.restore();
      if (sp.ring) {   /* a badge: a solid disc inside the ring with a star */
        x.save(); x.fillStyle = p[2]; x.globalAlpha = 0.95; x.beginPath(); x.arc(TW / 2, TH / 2, 30, 0, Math.PI * 2); x.fill();
        x.fillStyle = p[1]; x.font = '900 30px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★', TW / 2, TH / 2 + 1); x.restore();
      }
      url = cv.toDataURL('image/png');
    } catch (e) { url = ''; }
    return (THUMBS[id] = url);
  }
  function artOf(id) { var u = thumb(id); return u ? '<img src="' + u + '" alt="" aria-hidden="true" draggable="false">' : ''; }
  function tile(c, art, name, hint, active, role) {
    var b = c.h('<button type="button" class="sxtf-tile"><span class="sxtf-art"></span><span class="sxtf-name"></span><span class="sxtf-check" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-4.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>');
    b.querySelector('.sxtf-art').innerHTML = art;
    b.querySelector('.sxtf-name').textContent = name;
    b.title = hint || name;
    if (role === 'radio') { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(!!active)); }
    else b.setAttribute('aria-pressed', String(!!active));
    b.setAttribute('aria-label', name + (hint ? ': ' + hint : ''));
    if (active) b.classList.add('is-on');
    return b;
  }
  /* Settings for one look in use: a quiet inset card with the look's picture, its name and a remove button. */
  function tune(c, host, name, art, onRemove) {
    var card = c.h('<div class="sxtf-tune"><div class="sxtf-tune-h"><span class="sxtf-tune-art"></span><span class="sxtf-tune-n"></span><button type="button" class="sxtf-tune-x"></button></div><div class="sxtf-tune-b"></div></div>');
    card.querySelector('.sxtf-tune-art').innerHTML = SAMPLES[art] ? artOf(art) : '';
    if (!SAMPLES[art]) card.querySelector('.sxtf-tune-art').hidden = true;
    card.querySelector('.sxtf-tune-n').textContent = name;
    var x = card.querySelector('.sxtf-tune-x');
    x.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    x.setAttribute('aria-label', 'Remove ' + name);
    x.title = 'Remove ' + name;
    x.onclick = onRemove;
    host.appendChild(card);
    return card.querySelector('.sxtf-tune-b');
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  /* Always open: every look is visible at once, no expand step. */
  function openSection(c, title, help) {
    var s = c.ui.section(title);
    if (help) s.setAttribute('data-le-help', help);
    return s;
  }
  function k(c) { var d = c.doc(); return Math.max(d.width, d.height) / 1080; }

  /* ---------- Poster type ---------- */
  function write(c, ids, next, key, extra) {
    var t = LE.Scene && LE.Scene.tfxOf ? LE.Scene.tfxOf(next) : next;
    ids.forEach(function (id) { c.patch(id, Object.assign({ tfx: t || null }, extra || {}), key); });
  }
  function posterType(c, body, ids, l) {
    var fx = clone(l.tfx) || {};
    var s = openSection(c, 'Poster type', 'effects.postertype');
    s.classList.add('sxtf');
    var sb = s.querySelector('.sx-sec-body') || s;
    var desc = c.h('<p class="sxtf-desc">Bend, stack, wear or echo a headline. It stays editable.</p>');
    sb.appendChild(desc);
    var redraw = function () { c.renderPanel(true); };
    var change = function (mut, key, extra) { mut(fx); write(c, ids, fx, key, extra); };

    /* Bend: picture tiles (each drawn with the same bend maths the canvas uses), then its sliders */
    var wk = fx.warp ? fx.warp.kind : 'none';
    var row = c.h('<div class="sxtf-row"><span class="sxtf-lab">Bend <i>Pick one</i></span></div>');
    sb.appendChild(row);
    var bendGrid = c.h('<div class="sxtf-tiles" role="radiogroup" aria-label="Bend"></div>');
    row.appendChild(bendGrid);
    WARPS.forEach(function (w) {
      var t = tile(c, artOf(w[0]), w[1], BEND_HELP[w[0]], wk === w[0], 'radio');
      t.onclick = function () {
        var id = w[0];
        change(function (f) { if (id === 'none') delete f.warp; else f.warp = Object.assign({ amount: 0.5, waves: id === 'wave' ? 2 : 1.5, phase: 0 }, f.warp || {}, { kind: id }); });
        redraw();
      };
      bendGrid.appendChild(t);
    });
    if (fx.warp) {
      var bt = tune(c, sb, (WARPS.filter(function (w) { return w[0] === fx.warp.kind; })[0] || ['', 'Bend'])[1], 'bend', function () { change(function (f) { delete f.warp; }); redraw(); });
      bt.appendChild(c.ui.slider({ label: 'Bend amount', min: -100, max: 100, value: Math.round(fx.warp.amount * 100), reset: 50, fmt: function (v) { return v; }, onInput: function (v, key) { change(function (f) { f.warp.amount = v / 100 || 0.01; }, key); } }));
      if (fx.warp.kind === 'flag' || fx.warp.kind === 'wave') {
        bt.appendChild(c.ui.slider({ label: 'Waves', min: 1, max: 12, value: Math.round((fx.warp.waves || 1.5) * 2), reset: 3, fmt: function (v) { return (v / 2).toFixed(1); }, onInput: function (v, key) { change(function (f) { f.warp.waves = v / 2; }, key); } }));
        bt.appendChild(c.ui.slider({ label: 'Wave start', min: 0, max: 360, value: fx.warp.phase || 0, reset: 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { change(function (f) { f.warp.phase = v; }, key); } }));
      }
      bt.appendChild(c.ui.toggle('Keep inside the text box', !!fx.contain, function (on) { change(function (f) { if (on) f.contain = true; else delete f.contain; }); }));
    }

    /* Looks: picture tiles that switch on and off; each one's settings follow below */
    var lrow = c.h('<div class="sxtf-row"><span class="sxtf-lab">Looks <i>Tap to add · combine freely</i></span></div>');
    sb.appendChild(lrow);
    var lookGrid = c.h('<div class="sxtf-tiles"></div>');
    lrow.appendChild(lookGrid);
    var looks = [
      { id: 'stack', name: 'Fit to width', hint: 'Stacked headline: short lines grow, long lines shrink', on: function (on) {
        var cur = c.L(ids[0]), extra = null;
        if (on && cur && LE.textFx && LE.textFx.stackHeight) {
          var hh = LE.textFx.stackHeight(cur, c.fontCss ? c.fontCss(cur.font) : '"' + cur.font + '", sans-serif');
          extra = { h: hh, y: cur.y + (cur.h - hh) / 2 };
        }
        change(function (f) { if (on) f.stack = true; else delete f.stack; }, null, extra);
      } },
      { id: 'ring', name: 'Circle', hint: 'Words all the way round a circle, for badges and stamps', on: function (on) {
        var cur = c.L(ids[0]), extra = null;
        if (on && cur && Math.abs(cur.w - cur.h) > 2) { var side = Math.max(cur.w, cur.h); extra = { w: side, h: side, x: cur.x + (cur.w - side) / 2, y: cur.y + (cur.h - side) / 2 }; }
        change(function (f) { if (on) f.ring = true; else delete f.ring; }, null, extra);
      } },
      { id: 'rough', name: 'Worn print', hint: 'A grungy, printed texture', on: function (on) {
        change(function (f) { if (on) f.rough = { amount: 0.5, size: 1, seed: 1 + Math.floor(Math.random() * 9999) }; else delete f.rough; });
      } },
      { id: 'repeat', name: 'Repeat band', hint: 'The words repeat across the box, like a marquee', on: function (on) {
        change(function (f) { if (on) f.repeat = { sep: SEPS[0][0], rows: 1, gap: 0, offset: 0.5 }; else delete f.repeat; });
      } },
      { id: 'echo', name: 'Echo copies', hint: 'Stepped copies behind the words', on: function (on) {
        change(function (f) { if (on) f.echo = { count: 3, dx: 0, dy: -0.18, outline: true, fade: true }; else delete f.echo; });
      } },
      { id: 'skew', name: 'Lean', hint: 'The letters lean forward, like italics', on: function (on) {
        change(function (f) { if (on) f.skew = -12; else delete f.skew; });
      } }
    ];
    looks.forEach(function (lk) {
      var active = !!fx[lk.id];
      var t = tile(c, artOf(lk.id), lk.name, lk.hint, active, 'toggle');
      t.onclick = function () { lk.on(!active); redraw(); };
      lookGrid.appendChild(t);
    });

    var off = function (id) { return function () { change(function (f) { delete f[id]; }); redraw(); }; };
    if (fx.skew) tune(c, sb, 'Lean', 'skew', off('skew')).appendChild(c.ui.slider({ label: 'Lean', min: -30, max: 30, value: -Math.round(fx.skew || 0), reset: 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { change(function (f) { if (v) f.skew = -v; else delete f.skew; }, key); } }));
    if (fx.rough) {
      var rt = tune(c, sb, 'Worn print', 'rough', off('rough'));
      rt.appendChild(c.ui.slider({ label: 'Wear', min: 5, max: 100, value: Math.round(fx.rough.amount * 100), reset: 50, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { change(function (f) { f.rough.amount = v / 100; }, key); } }));
      rt.appendChild(c.ui.slider({ label: 'Grain size', min: 20, max: 300, value: Math.round(fx.rough.size * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { change(function (f) { f.rough.size = v / 100; }, key); } }));
    }
    if (fx.repeat) {
      var pt = tune(c, sb, 'Repeat band', 'repeat', off('repeat'));
      pt.appendChild(c.ui.slider({ label: 'Rows', min: 1, max: 12, value: fx.repeat.rows, reset: 1, onInput: function (v, key) {
        var cur = c.L(ids[0]);
        var need = cur ? (cur.size || 48) * (cur.lineHeight || 1.2) * (1 + (fx.repeat.gap || 0)) * v : null;
        change(function (f) { f.repeat.rows = v; }, key, need && cur.h < need ? { h: need } : null);
      } }));
      var srow = c.h('<div class="sxtf-row"><span class="sxtf-lab">Separator</span></div>');
      pt.appendChild(srow);
      var sc = LE.pk.chips(srow, SEPS.map(function (x) { return { id: x[0], label: x[1] }; }), { value: fx.repeat.sep, label: 'Separator', onChange: function (id) { change(function (f) { f.repeat.sep = id; }); } });
      sc.el.classList.add('sxtf-chips');
      pt.appendChild(c.ui.slider({ label: 'Slide', min: 0, max: 100, value: Math.round((fx.repeat.shift || 0) * 100), reset: 0, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { change(function (f) { f.repeat.shift = v / 100; }, key); } }));
    }
    if (fx.echo) {
      var et = tune(c, sb, 'Echo copies', 'echo', off('echo'));
      et.appendChild(c.ui.slider({ label: 'Copies', min: 1, max: 10, value: fx.echo.count, reset: 3, onInput: function (v, key) { change(function (f) { f.echo.count = v; }, key); } }));
      et.appendChild(c.ui.slider({ label: 'Step across', min: -60, max: 60, value: Math.round(fx.echo.dx * 100), reset: 0, onInput: function (v, key) { change(function (f) { f.echo.dx = v / 100; }, key); } }));
      et.appendChild(c.ui.slider({ label: 'Step up or down', min: -60, max: 60, value: Math.round(fx.echo.dy * 100), reset: -18, onInput: function (v, key) { change(function (f) { f.echo.dy = v / 100; }, key); } }));
      et.appendChild(c.ui.toggle('Outlined copies', !!fx.echo.outline, function (on) { change(function (f) { f.echo.outline = !!on; }); }));
      et.appendChild(c.ui.swatchBtn(fx.echo.color || l.color || '#17131F', 'Copy colour', function (btn) {
        c.colorPop(btn, { value: fx.echo.color || l.color || '#17131F', title: 'Copy colour', onChange: function (v, key) { btn.querySelector('i').style.background = v; change(function (f) { f.echo.color = v; }, key); } });
      }));
    }
    if (l.tfx) {
      var clr = c.h('<button type="button" class="sxtf-clear">Reset all poster type</button>');
      clr.onclick = function () { write(c, ids, null); redraw(); };
      sb.appendChild(clr);
    }
    var behind = photoUnder(c, l);
    if (behind) {
      var b = c.h('<button type="button" class="sxtf-behind" data-le-help="effects.textbehind"><span class="sxtf-behind-art" aria-hidden="true"><svg viewBox="0 0 40 40"><text x="20" y="22" text-anchor="middle" dominant-baseline="central" font="900 15px system-ui">TEXT</text><circle cx="20" cy="15" r="6"/><path d="M8 40c1-9 6-14 12-14s11 5 12 14z"/></svg></span><span class="sxtf-behind-t"><b>Put text behind subject</b><small>The person or product steps in front of your words</small></span></button>');
      b.onclick = function () { textBehind(c, l.id); };
      sb.appendChild(b);
    }
    body.appendChild(s);
  }

  /* ---------- Put text behind subject ---------- */
  function overlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }
  /* The photo under a text: the top-most image layer below it that it overlaps (a cut-out copy already there counts too). */
  function photoUnder(c, t) {
    if (!t) return null;
    var ls = c.scene.layers(), i = ls.findIndex(function (x) { return x.id === t.id; });
    for (var j = i - 1; j >= 0; j--) {
      var l = ls[j];
      if (l.type === 'image' && l.src && !l.model3d && overlap(l, t)) return l;
    }
    /* behind the whole page: a page-size photo at the bottom */
    return null;
  }
  function textsOver(c, img) {
    var ls = c.scene.layers(), i = ls.findIndex(function (x) { return x.id === img.id; });
    return ls.slice(i + 1).filter(function (x) { return x.type === 'text' && overlap(x, img); });
  }
  function textBehind(c, id, opts) {
    opts = opts || {};
    c = c || window.LEStudio;
    var sel = id ? c.L(id) : c.one();
    var img = null, text = null;
    if (sel && sel.type === 'text') { text = sel; img = photoUnder(c, sel); }
    else if (sel && sel.type === 'image') { img = sel; text = textsOver(c, sel).pop() || null; }
    if (!img) { c.toast('Put a photo under the text first, then try again.'); return Promise.resolve(null); }
    if (!text) { c.toast('Add a headline over the photo, then try again.'); return Promise.resolve(null); }
    var over = textsOver(c, img);
    var top = over[over.length - 1] || text;
    var spec = clone(img);
    delete spec.id; delete spec.slot; delete spec.cutout; delete spec.groupId;
    spec.name = 'Subject (in front of the text)';
    var copyId;
    c.batch(function () {
      copyId = c.scene.add(spec);
      var idx = c.scene.layers().findIndex(function (x) { return x.id === top.id; });
      c.scene.order(copyId, idx + 1);
    });
    var M = LE.modules;
    var need = window.LEStudioCutout ? Promise.resolve() : (M && M.need ? M.need('cutout') : Promise.reject(new Error('no cut-out')));
    return need.then(function () {
      return window.LEStudioCutout.run(copyId, opts.model ? { quiet: true, model: opts.model } : { quiet: true });
    }).then(function (res) {
      if (!res) { c.scene.remove([copyId]); return null; }
      c.scene.select([text.id]);
      c.toast('The headline now sits behind the subject. Move the text freely; delete “Subject” to undo the look.');
      return { copy: copyId, text: text.id, photo: img.id };
    }, function (err) {
      try { c.scene.remove([copyId]); } catch (e) { /* gone */ }
      c.toast('The subject could not be cut out' + (err && err.message ? ': ' + err.message : '.'));
      return null;
    });
  }
  CMDS.textBehind = function (c, id) { return textBehind(c, id); };

  (H.textEffects = H.textEffects || []).push(function (c, body, ids, l) { posterType(c, body, ids, l); });
  P._textFx = { posterType: posterType, textBehind: textBehind, photoUnder: photoUnder };
  LE.studioTextFx = { textBehind: function (id, opts) { return textBehind(window.LEStudio, id, opts); }, photoUnder: function (id) { var c = window.LEStudio; return photoUnder(c, c.L(id)); } };
})();
