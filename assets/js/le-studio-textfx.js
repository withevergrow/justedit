/* JustEdit studio: Poster type (Effects → a selected text) and "Put text behind subject". Loaded on demand (module
   "textfx" in le-studio-lazy.js) when the Effects panel draws a text layer, or for the textBehind command.

   Poster type edits layer.tfx (drawn by le-text-fx.js): a bend (flag, wave, arch, valley, bulge, rise), fit each line to
   the width (a stacked headline), a lean, a worn print texture, a repeated band with a separator, and echo copies. Every
   control is one undo step per gesture; the words stay live text.

   Put text behind subject: one tap. It copies the photo under the text, cuts the subject out of the copy with the studio's
   background remover (le-studio-cutout.js, on this device) and places the copy above the text, so the headline reads
   behind the person or product. The original photo is untouched; delete the copy to undo the look.
   The Text behind subject dialog (openDialog, below) is the way in from the studio: preview, words, font, size, weight,
   spacing, colour, position, then Insert. textBehind stays for agents and the one-tap path. */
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
    var paired = behindPair(c, l), behind = paired || photoUnder(c, l);
    if (behind) {
      var b = c.h('<button type="button" class="sxtf-behind" data-le-help="effects.textbehind"><span class="sxtf-behind-art" aria-hidden="true"><svg viewBox="0 0 40 40"><text x="20" y="22" text-anchor="middle" dominant-baseline="central" font="900 15px system-ui">TEXT</text><circle cx="20" cy="15" r="6"/><path d="M8 40c1-9 6-14 12-14s11 5 12 14z"/></svg></span><span class="sxtf-behind-t"><b>' + (paired ? 'Edit text behind' : 'Put text behind subject') + '</b><small>' + (paired ? 'Change the words, font, colour and place' : 'The person or product steps in front of your words') + '</small></span></button>');
      b.onclick = function () { openDialog(c, l.id); };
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

  /* ---------- The Text behind subject dialog ----------
     One place to make or change the look: a live preview of the photo with the words and the subject cut out in front,
     the words, font, size, weight, letter spacing, colour, capitals and position (presets or drag), then Insert.
     The subject is found on this device while the person types; the model download (when it is not here yet) shows its
     size and progress. Insert makes one undo step: a normal text layer above the photo and a cut-out copy of the photo
     above the text. Selecting that text later offers "Edit text behind", which opens this dialog again. */
  var SUBJECT = 'Subject (in front of the text)';
  var TB_FONTS = ['Anton', 'Bebas Neue', 'Archivo Black', 'Oswald', 'Playfair Display', 'Pacifico'];
  var TB_COLORS = [['#FFFFFF', 'White'], ['#111111', 'Black'], ['#F2CF86', 'Gold'], ['#FF4F5E', 'Coral'], ['#2F6BFF', 'Blue'], ['#19C3A6', 'Mint']];
  var TB_MIN = 120;   /* smallest photo side, in pixels, the subject finder works on */
  var MASKS = {};     /* photo src → { mask, model, asset } found this session, so reopening is instant */
  function isSubjectCopy(l) { return !!(l && l.type === 'image' && l.cutout && (l.name || '').indexOf('Subject (in front') === 0); }
  /* A text already behind a subject: the cut-out copy above it, and the photo under it. */
  function behindPair(c, t) {
    if (!t || t.type !== 'text') return null;
    var ls = c.scene.layers(), i = ls.findIndex(function (x) { return x.id === t.id; });
    for (var j = i + 1; j < ls.length; j++) {
      if (isSubjectCopy(ls[j]) && overlap(ls[j], t)) {
        for (var k = i - 1; k >= 0; k--) if (ls[k].type === 'image' && ls[k].src === ls[j].src && !isSubjectCopy(ls[k])) return { copy: ls[j], photo: ls[k], text: t };
        return { copy: ls[j], photo: null, text: t };
      }
    }
    return null;
  }
  /* What the dialog works on, from an id or the selection: { photo, text, copy } (any may be null). */
  function tbTarget(c, id) {
    var l = id ? c.L(id) : c.one();
    if (l && l.type === 'text') {
      var pr = behindPair(c, l);
      if (pr) return { photo: pr.photo || pr.copy, text: l, copy: pr.copy };
      return { photo: photoUnder(c, l), text: l, copy: null };
    }
    if (isSubjectCopy(l)) {
      var ls = c.scene.layers(), i = ls.findIndex(function (x) { return x.id === l.id; });
      for (var j = i - 1; j >= 0; j--) if (ls[j].type === 'text' && overlap(ls[j], l)) { var p2 = behindPair(c, ls[j]); if (p2) return { photo: p2.photo || l, text: ls[j], copy: l }; }
    }
    if (l && l.type === 'image' && l.src && !l.model3d) return { photo: l, text: null, copy: null };
    var t = c.targetImage && c.targetImage();
    return { photo: t && t.type === 'image' && t.src ? t : null, text: null, copy: null };
  }
  /* A canvas whose alpha is the mask (opaque greyscale masks are turned into alpha). */
  function alphaMask(src) {
    var w = src.width, h = src.height, out = document.createElement('canvas');
    out.width = w; out.height = h;
    var o = out.getContext('2d');
    o.drawImage(src, 0, 0);
    var img = o.getImageData(0, 0, w, h), d = img.data, opaque = true, i;
    for (i = 3; i < d.length; i += 4 * 97) if (d[i] < 255) { opaque = false; break; }
    if (opaque) {
      for (i = 0; i < d.length; i += 4) { d[i + 3] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = d[i + 1] = d[i + 2] = 255; }
      o.putImageData(img, 0, 0);
    }
    return out;
  }
  /* The top of the subject, 0…1 down the visible (cropped) photo, or null. */
  function subjectTop(mask, crop) {
    var w = mask.width, h = mask.height, d = mask.getContext('2d').getImageData(0, 0, w, h).data;
    var x0 = Math.floor(crop.x * w), x1 = Math.ceil((crop.x + crop.w) * w), y0 = Math.floor(crop.y * h), y1 = Math.ceil((crop.y + crop.h) * h);
    for (var y = y0; y < y1; y++) {
      var n = 0;
      for (var x = x0; x < x1; x++) if (d[(y * w + x) * 4 + 3] > 128 && ++n > Math.max(2, (x1 - x0) * 0.01)) return (y - y0) / ((y1 - y0) || 1);
    }
    return null;
  }
  function mb(bytes) { return Math.max(1, Math.round(bytes / 1048576)); }
  function remover() {
    if (LE.bgRemove) return Promise.resolve(LE.bgRemove);
    var root = new URL('../../', document.querySelector('script[src*="le-studio-textfx"]') ? document.querySelector('script[src*="le-studio-textfx"]').src : location.href).href;
    return (LE.lazy ? LE.lazy(root + 'assets/js/le-bgremove.js') : Promise.reject(new Error('no loader'))).then(function () {
      if (!LE.bgRemove) throw new Error('The subject finder could not load.');
      return LE.bgRemove;
    });
  }

  function openDialog(c, id) {
    c = c || window.LEStudio;
    var tg = tbTarget(c, id);
    if (!tg.photo) return pickPhoto(c);
    var photo = tg.photo, mem = c.mem[photo.src];
    var crop = photo.crop || { x: 0, y: 0, w: 1, h: 1 };
    var editing = !!tg.copy, t0 = tg.text;
    var st = {
      text: t0 ? t0.text : 'HELLO', font: t0 ? t0.font : 'Anton', weight: t0 ? (t0.weight || 400) : 400, color: t0 ? (t0.color || '#FFFFFF') : '#FFFFFF',
      ls: t0 ? (t0.letterSpacing || 0) : 0, upper: t0 ? !!t0.uppercase : false, size: t0 ? t0.size : 0, auto: !t0,
      tx: t0 ? (t0.x + t0.w / 2 - photo.x) / photo.w : 0.5, ty: t0 ? (t0.y + t0.h / 2 - photo.y) / photo.h : 0.3, pos: t0 ? null : 'auto'
    };
    var job = { state: 'idle', mask: null, model: null, asset: null, top: null, ac: null };
    var root = c.h('<div class="sxtb">' +
      '<div class="sxtb-view"><div class="sxtb-stage"><canvas class="sxtb-photo" aria-hidden="true"></canvas>' +
      '<div class="sxtb-text" tabindex="0" role="button" aria-label="Your words. Drag them, or use the arrow keys, to move them."></div>' +
      '<canvas class="sxtb-subject" aria-hidden="true"></canvas><i class="sxtb-guide" aria-hidden="true"></i>' +
      '<div class="sxtb-busy" role="status" aria-live="polite"><span class="sxtb-spin" aria-hidden="true"></span><p class="sxtb-msg"></p><div class="sxtb-bar"><i></i></div><div class="sxtb-acts"></div></div>' +
      '</div><p class="sxtb-hint">Drag the words to place them. The subject stays in front.</p></div>' +
      '<div class="sxtb-form"></div></div>');
    var stage = root.querySelector('.sxtb-stage'), pc = root.querySelector('.sxtb-photo'), sc = root.querySelector('.sxtb-subject');
    var tx = root.querySelector('.sxtb-text'), busy = root.querySelector('.sxtb-busy'), guide = root.querySelector('.sxtb-guide');
    var form = root.querySelector('.sxtb-form'), spin = root.querySelector('.sxtb-spin');
    if (LE.fb && LE.fb.think) { spin.style.cssText = 'border:0;animation:none'; LE.fb.think(spin.appendChild(document.createElement('span')), '', 18); }   /* the thinking orb */
    stage.style.aspectRatio = photo.w + ' / ' + photo.h;
    stage.style.setProperty('--ar', String(photo.w / photo.h));
    c.openModal(editing ? 'Edit text <em>behind</em>' : 'Text behind <em>subject</em>', root, { big: true });
    var foot = c.modalFoot();
    var note = c.h('<p class="sx-note sxtb-note" aria-live="polite"></p>');
    var cancel = c.h('<button type="button" class="btn">Cancel</button>');
    var go = c.h('<button type="button" class="btn btn-primary sxtb-go">' + (editing ? 'Save changes' : 'Insert') + '</button>');
    if (foot) { foot.innerHTML = ''; foot.appendChild(note); foot.appendChild(cancel); foot.appendChild(go); }
    cancel.onclick = function () { c.closeModal(); };
    c.S.onModalClose = function () { if (job.ac) job.ac.abort(); job.closed = true; if (job.shim) { job.shim.stop(); job.shim = null; } };

    /* ---- preview ---- */
    function paintPhoto() {
      var src = mem && mem.canvas;
      var W = Math.max(1, Math.round(stage.clientWidth * (window.devicePixelRatio || 1))), H = Math.max(1, Math.round(W * photo.h / photo.w));
      [pc, sc].forEach(function (cv) { cv.width = W; cv.height = H; });
      if (!src) return;
      var iw = src.width, ih = src.height;
      pc.getContext('2d').drawImage(src, crop.x * iw, crop.y * ih, crop.w * iw, crop.h * ih, 0, 0, W, H);
      var x = sc.getContext('2d');
      x.clearRect(0, 0, W, H);
      if (job.mask) {
        x.drawImage(src, crop.x * iw, crop.y * ih, crop.w * iw, crop.h * ih, 0, 0, W, H);
        x.globalCompositeOperation = 'destination-in';
        var mw = job.mask.width, mh = job.mask.height;
        x.drawImage(job.mask, crop.x * mw, crop.y * mh, crop.w * mw, crop.h * mh, 0, 0, W, H);
        x.globalCompositeOperation = 'source-over';
      }
      stage.classList.toggle('has-subject', !!job.mask);
    }
    function words() { return st.upper ? st.text.toUpperCase() : st.text; }
    function fitSize() {
      var cx = document.createElement('canvas').getContext('2d'), lines = words().split('\n'), widest = 1;
      cx.font = st.weight + ' 100px ' + c.fontCss(st.font);
      var gaps = 0;
      lines.forEach(function (ln) { var mw = cx.measureText(ln).width; if (mw > widest) { widest = mw; gaps = Math.max(0, ln.length - 1); } });
      var s = 100 * Math.max(photo.w * 0.3, photo.w * 0.9 - st.ls * gaps) / widest;
      return Math.max(12, Math.round(Math.min(s, photo.h * 0.42 / Math.max(1, lines.length))));
    }
    function boxH() { return Math.round(st.size * 1.05 * Math.max(1, words().split('\n').length)); }
    function place(p) {
      var hh = boxH() / photo.h;
      if (p === 'top') st.ty = 0.05 + hh / 2;
      else if (p === 'centre') st.ty = 0.5;
      else if (p === 'bottom') st.ty = 0.95 - hh / 2;
      else if (p === 'head') st.ty = job.top != null ? job.top + hh * 0.3 : 0.05 + hh / 2;
      st.tx = 0.5;
      st.ty = Math.max(Math.min(0.5, hh / 2), Math.min(Math.max(0.5, 1 - hh / 2), st.ty));
    }
    function paintText() {
      if (st.auto) st.size = fitSize();
      if (st.pos) place(st.pos === 'auto' ? (job.top != null ? 'head' : 'top') : st.pos);
      var k = stage.clientWidth / photo.w;
      tx.textContent = words() || ' ';
      tx.style.fontFamily = c.fontCss(st.font);
      tx.style.fontWeight = st.weight;
      tx.style.color = st.color;
      tx.style.fontSize = (st.size * k) + 'px';
      tx.style.letterSpacing = (st.ls * k) + 'px';
      tx.style.width = (photo.w * 0.96 * k) + 'px';
      tx.style.left = (st.tx * 100) + '%';
      tx.style.top = (st.ty * 100) + '%';
      if (sizeSl) sizeSl.set(Math.round(st.size));
      posSync();
    }
    function loadFont() {
      var F = LE.fonts;
      if (F && F.load) F.load(st.font, { weights: [st.weight], text: words() }).catch(function () {}).then(function () { if (!job.closed) paintText(); });
    }
    function redraw() { paintText(); }

    /* ---- drag and keys ---- */
    var drag = null;
    tx.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      tx.setPointerCapture && tx.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, tx: st.tx, ty: st.ty };
      tx.classList.add('is-drag');
    });
    tx.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var r = stage.getBoundingClientRect();
      st.pos = null;
      st.tx = Math.max(0, Math.min(1, drag.tx + (e.clientX - drag.x) / r.width));
      st.ty = Math.max(0, Math.min(1, drag.ty + (e.clientY - drag.y) / r.height));
      var snap = Math.abs(st.tx - 0.5) < 0.02;
      if (snap) st.tx = 0.5;
      guide.classList.toggle('is-on', snap);
      paintText();
    });
    function endDrag() { drag = null; tx.classList.remove('is-drag'); guide.classList.remove('is-on'); }
    tx.addEventListener('pointerup', endDrag);
    tx.addEventListener('pointercancel', endDrag);
    tx.addEventListener('keydown', function (e) {
      var d = e.shiftKey ? 0.05 : 0.01, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      if (!m) return;
      e.preventDefault();
      st.pos = null;
      st.tx = Math.max(0, Math.min(1, st.tx + m[0]));
      st.ty = Math.max(0, Math.min(1, st.ty + m[1]));
      paintText();
    });

    /* ---- form ---- */
    function field(label, node, cls) {
      var f = c.h('<div class="sxtb-field' + (cls ? ' ' + cls : '') + '"><span class="sxtb-label">' + c.esc(label) + '</span></div>');
      f.appendChild(node);
      form.appendChild(f);
      return f;
    }
    var ta = c.h('<textarea class="sxtb-words" rows="2" maxlength="80" aria-label="Your words" spellcheck="false"></textarea>');
    ta.value = st.text;
    ta.addEventListener('input', function () { st.text = ta.value; paintText(); loadFont(); });
    field('Your words', ta);
    ta.insertAdjacentHTML('afterend', '<small class="sxtb-tip">Short and bold works best: one or two words.</small>');

    var fonts = c.h('<div class="sxtb-fonts" role="group" aria-label="Font"></div>');
    var list = TB_FONTS.indexOf(st.font) < 0 ? [st.font].concat(TB_FONTS.slice(0, 5)) : TB_FONTS.slice();
    function drawFonts() {
      fonts.innerHTML = '';
      list.forEach(function (fam) {
        var b = c.h('<button type="button" class="sxtb-font" aria-pressed="' + (fam === st.font) + '"><span>' + c.esc(fam) + '</span></button>');
        b.firstChild.style.fontFamily = c.fontCss(fam);
        b.onclick = function () { st.font = fam; drawFonts(); paintText(); loadFont(); };
        fonts.appendChild(b);
        if (LE.fonts && LE.fonts.load) LE.fonts.load(fam, { weights: [400], text: fam }).catch(function () {});
      });
      var more = c.h('<button type="button" class="sxtb-font is-more" aria-expanded="false">' + c.ic('search') + '<span>More fonts</span></button>');
      more.onclick = function () {
        var M = LE.modules;
        var host = form.querySelector('.sxtb-morefonts');
        if (host) { host.remove(); more.setAttribute('aria-expanded', 'false'); return; }
        host = c.h('<div class="sxtb-morefonts"><span class="skel skel-row"></span></div>');
        fonts.parentNode.appendChild(host);
        more.setAttribute('aria-expanded', 'true');
        Promise.resolve(LE.lab || (M && M.need ? M.need('studiolab') : null)).then(function () {
          host.innerHTML = '';
          if (!LE.lab) { host.textContent = 'More fonts could not open. Try again.'; return; }
          var pk = LE.lab.fontPicker(host, { value: st.font, sample: (words() || 'Aa').split('\n')[0].slice(0, 12), onChange: function (fam) {
            st.font = fam; if (list.indexOf(fam) < 0) list = [fam].concat(list.slice(0, 5)); drawFonts(); paintText(); loadFont();
          } });
          var btn = pk.el.querySelector('.sx-lab-font'); if (btn) btn.click();
        }, function () { host.textContent = 'More fonts could not open. Try again.'; });
      };
      fonts.appendChild(more);
    }
    drawFonts();
    field('Font', fonts);

    var sizeSl = c.ui.slider({ label: 'Size', min: 12, max: Math.max(60, Math.round(photo.h * 0.8)), value: Math.round(st.size || 100), reset: null,
      onInput: function (v) { st.auto = false; st.size = v; paintText(); } });
    var sizeF = field('Size', sizeSl, 'is-slider');
    var fit = c.h('<button type="button" class="btn btn-sm sxtb-fit">' + c.ic('fit') + '<span>Fit to width</span></button>');
    fit.onclick = function () { st.auto = true; paintText(); };
    sizeF.appendChild(fit);

    field('Weight', c.ui.seg([[400, 'Regular'], [700, 'Bold'], [900, 'Black']], st.weight >= 800 ? 900 : st.weight >= 600 ? 700 : 400, function (v) { st.weight = v; paintText(); loadFont(); }));
    field('Letter spacing', c.ui.slider({ label: 'Letter spacing', min: -20, max: 60, value: Math.round(st.ls / Math.max(1, st.size || 100) * 100), reset: 0, fmt: function (v) { return v + '%'; },
      onInput: function (v) { st.lsPct = v; st.ls = Math.round(v / 100 * (st.size || 100) * 10) / 10; paintText(); } }), 'is-slider');

    var cols = c.h('<div class="sxtb-colors" role="group" aria-label="Colour"></div>');
    function drawColors() {
      cols.innerHTML = '';
      var known = TB_COLORS.some(function (x) { return x[0].toLowerCase() === String(st.color).toLowerCase(); });
      TB_COLORS.forEach(function (cl) {
        var b = c.h('<button type="button" class="sxtb-color" aria-label="' + cl[1] + '" title="' + cl[1] + '" aria-pressed="' + (cl[0].toLowerCase() === String(st.color).toLowerCase()) + '"><i></i></button>');
        b.firstChild.style.background = cl[0];
        b.onclick = function () { st.color = cl[0]; drawColors(); paintText(); };
        cols.appendChild(b);
      });
      var own = c.ui.swatchBtn(st.color, known ? 'Other colour' : 'Your colour', function (btn) {
        c.colorPop(btn, { value: st.color, title: 'Text colour', onChange: function (v) { st.color = v; btn.querySelector('i').style.background = v; paintText(); } });
      });
      own.classList.add('sxtb-own');
      if (!known) own.setAttribute('aria-pressed', 'true');
      cols.appendChild(own);
    }
    drawColors();
    field('Colour', cols);
    field('Capitals', c.ui.toggle('All capitals', st.upper, function (on) { st.upper = !!on; paintText(); loadFont(); }), 'is-toggle');

    var posBox = c.h('<div class="sxtb-pos" role="group" aria-label="Position"></div>');
    var POS = [['top', 'Top'], ['centre', 'Centre'], ['bottom', 'Bottom'], ['head', 'Behind the head']];
    POS.forEach(function (p) {
      var b = c.h('<button type="button" class="sxtb-posbtn" data-pos="' + p[0] + '" aria-pressed="false"><i class="sxtb-posart is-' + p[0] + '" aria-hidden="true"></i><span>' + p[1] + '</span></button>');
      b.onclick = function () { st.pos = p[0]; paintText(); };
      posBox.appendChild(b);
    });
    function posSync() {
      var cur = st.pos === 'auto' ? (job.top != null ? 'head' : 'top') : st.pos;
      posBox.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.pos === cur));
        if (b.dataset.pos === 'head') { b.disabled = job.top == null; b.title = job.top == null ? 'Ready once the subject is found' : ''; }
      });
    }
    field('Position', posBox);
    form.insertAdjacentHTML('beforeend', '<p class="sxtb-privacy">Your photo never leaves this device.</p>');

    /* ---- subject: found on this device ---- */
    function show(state, msg, frac, acts) {
      job.state = state;
      /* The working overlay over the preview while the subject is found (le-ai-shimmer.js), under the message box. */
      var working = (state === 'busy' || state === 'download') && !job.closed;
      if (working && !job.shim && LE.aiWorking) job.shim = LE.aiWorking(stage, { before: busy });
      if (job.shim) { if (working) job.shim.setProgress(frac); else { job.shim.stop(); job.shim = null; } }
      stage.classList.toggle('is-busy', state === 'busy' || state === 'download');
      stage.classList.toggle('is-ask', state === 'ask' || state === 'error');
      busy.hidden = state === 'ready';
      busy.querySelector('.sxtb-msg').textContent = msg || '';
      var bar = busy.querySelector('.sxtb-bar');
      bar.hidden = !(state === 'busy' || state === 'download');
      bar.classList.toggle('is-busy', frac == null);
      bar.firstChild.style.width = frac == null ? '' : Math.round(frac * 100) + '%';
      busy.querySelector('.sxtb-spin').hidden = !(state === 'busy' || state === 'download');
      var ac = busy.querySelector('.sxtb-acts');
      ac.innerHTML = '';
      (acts || []).forEach(function (a) {
        var b = c.h('<button type="button" class="btn btn-sm' + (a.primary ? ' btn-primary' : '') + '">' + c.esc(a.label) + '</button>');
        b.onclick = a.fn;
        ac.appendChild(b);
      });
      go.disabled = state !== 'ready';
      note.textContent = state === 'ready' ? 'Found on this device.' : state === 'error' ? '' : state === 'ask' ? '' : 'Insert is ready once the subject is found.';
    }
    function ready(mask, model, asset) {
      job.mask = alphaMask(mask); job.model = model; job.asset = asset || null;
      job.top = subjectTop(job.mask, crop);
      MASKS[photo.src] = { mask: job.mask, model: model, asset: job.asset };
      show('ready');
      paintPhoto(); paintText();
    }
    function fail(code, extra) {
      var acts = [{ label: 'Pick another photo', fn: function () { job.closed = true; if (job.ac) job.ac.abort(); pickPhoto(c); } }];
      var msg = {
        small: 'This photo is too small to find a subject (it needs at least ' + TB_MIN + ' pixels on each side). Pick a larger photo.',
        'no-subject': 'No clear subject found. This works best with one person, pet or object that stands out from the background. Try another photo, or cut it out by hand in Remove background.',
        offline: 'You are offline, and the subject finder is not on this device yet. Connect once to download it; after that it works offline.',
        download: 'The download did not finish. Check your connection and try again.',
        quota: 'There is not enough free space on this device for the download. Free up some space and try again.',
        unsupported: 'This browser cannot run the subject finder. Try a recent Chrome, Edge, Firefox or Safari.',
        memory: 'This device ran out of memory for this photo. Close other tabs or apps and try again.'
      }[code] || 'Finding the subject stopped' + (extra ? ': ' + extra : '.') + ' Try again.';
      if (code !== 'small' && code !== 'unsupported') acts.unshift({ label: 'Try again', primary: true, fn: function () { detect(); } });
      if (code === 'no-subject' && window.LEStudioCutout) acts.push({ label: 'Cut out by hand', fn: function () { c.closeModal(); c.scene.select([photo.id]); window.LEStudioCutout.open(photo.id); } });
      show('error', msg, null, acts);
    }
    function detect(confirmed) {
      if (job.closed) return;
      var have = MASKS[photo.src];
      if (have) return ready(have.mask, have.model, have.asset);
      if (tg.copy && tg.copy.cutout && c.mem[tg.copy.cutout.asset] && c.mem[tg.copy.cutout.asset].canvas) return ready(c.mem[tg.copy.cutout.asset].canvas, tg.copy.cutout.model, tg.copy.cutout.asset);
      if (!mem || !mem.canvas) { show('busy', 'Loading the photo...'); setTimeout(function () { mem = c.mem[photo.src]; if (mem && mem.canvas) paintPhoto(); detect(confirmed); }, 400); return; }
      if (Math.min(mem.canvas.width, mem.canvas.height) < TB_MIN) return fail('small');
      show('busy', 'Finding the subject on this device...');
      var M = LE.modules, bg, model;
      Promise.resolve(window.LEStudioCutout || (M && M.need ? M.need('cutout') : null)).then(remover).then(function (b) {
        bg = b;
        var pref = window.LEStudioCutout && LEStudioCutout.model ? LEStudioCutout.model() : 'u2netp';
        var cands = [pref, 'u2net-int8', 'u2netp'].filter(function (m, i, a) { var d = bg.model(m); return d && d.subject !== 'people' && a.indexOf(m) === i; });
        return cands.reduce(function (p, m) { return p.then(function (got) { return got || bg.isCached(m).then(function (y) { return y ? m : null; }); }); }, Promise.resolve(null))
          .then(function (cached) {
            model = cached || 'u2netp';
            if (cached) return true;
            if (navigator.onLine === false) { var e = new Error('offline'); e.code = 'offline'; throw e; }
            return bg.downloadSize(model).then(function (ds) {
              job.bytes = ds.bytes;
              var d = LE.downloads && typeof LE.downloads.request === 'function' ? LE.downloads : null;
              if (confirmed) return d ? Promise.resolve(d.request({ id: model, name: 'Subject finder', bytes: ds.bytes, kind: 'model', quiet: true, confirmed: true })).then(function () { return true; }, function () { return true; }) : true;
              if (!d) return ds.bytes <= 60e6;
              return Promise.resolve(d.request({ id: model, name: 'Subject finder', bytes: ds.bytes, kind: 'model', reason: 'Put text behind a subject', quiet: true })).then(function (r) {
                if (r && r.why === 'space') { var q = new Error('quota'); q.code = 'quota'; throw q; }
                return !!(r && r.ok);
              });
            });
          });
      }).then(function (ok) {
        if (job.closed) return null;
        if (!ok) {
          show('ask', 'To find the subject, this device needs the subject finder once: a ' + mb(job.bytes || 5e6) + ' MB download. After that it works offline, and your photo never leaves this device.', null,
            [{ label: 'Download ' + mb(job.bytes || 5e6) + ' MB and continue', primary: true, fn: function () { detect(true); } }]);
          return null;
        }
        job.ac = new AbortController();
        return bg.gate(model, { title: 'Text behind subject', run: function () {
          return bg.cutout(mem.canvas, { model: model, signal: job.ac.signal, onProgress: function (p) {
            if (job.closed) return;
            if (p.stage === 'running') show('busy', 'Finding the subject on this device...');
            else if (p.total && !p.cached) show('download', 'Downloading the subject finder: ' + mb(p.loaded || 0) + ' of ' + mb(p.total) + ' MB (once only)', Math.min(1, (p.loaded || 0) / p.total));
            else show('busy', 'Getting the subject finder ready...');
          } }).catch(function (e) {
            /* Not a fault of this device (no subject, offline, cancelled): handed back without the support gate recording a failure. */
            if (e && (e.name === 'AbortError' || /^(cancelled|offline|download|quota|no-subject)$/.test(e.code || ''))) return { failed: e };
            throw e;
          });
        } }).then(function (res) {
          if (res && res.failed) throw res.failed;
          if (job.closed) return;
          if (!res || !res.mask) { fail('unsupported'); return; }
          ready(res.mask, model, null);
        });
      }).catch(function (err) {
        if (job.closed || (err && (err.name === 'AbortError' || err.code === 'cancelled'))) return;
        fail((err && err.code) || 'engine', err && err.message);
      });
    }

    /* ---- insert ---- */
    go.onclick = function () {
      if (job.state !== 'ready' || go.disabled) return;
      go.disabled = true;
      go.classList.add('is-busy');
      var hgt = boxH(), w = Math.round(photo.w * 0.96);
      var props = { text: st.text || ' ', font: st.font, weight: st.weight, color: st.color, size: Math.round(st.size), letterSpacing: st.ls, uppercase: st.upper,
        align: 'center', lineHeight: 1, w: w, h: hgt, x: Math.round(photo.x + st.tx * photo.w - w / 2), y: Math.round(photo.y + st.ty * photo.h - hgt / 2) };
      var asset = job.asset ? Promise.resolve(job.asset) : window.LEStudioCutout.storeMask(job.mask);
      asset.then(function (aid) {
        job.asset = aid;
        if (MASKS[photo.src]) MASKS[photo.src].asset = aid;
        var textId = t0 ? t0.id : null, copy = tg.copy;
        c.batch(function () {
          if (textId) c.patch(textId, props);
          else {
            textId = c.scene.add(Object.assign({ type: 'text', name: 'Text behind' }, props));
            var pi = c.scene.layers().findIndex(function (x) { return x.id === photo.id; });
            c.scene.order(textId, pi + 1);
          }
          if (!copy || !c.L(copy.id)) {
            var spec = clone(photo);
            delete spec.id; delete spec.slot; delete spec.groupId;
            spec.name = SUBJECT;
            spec.cutout = { asset: aid, enabled: true, model: job.model || '', feather: 0, refine: 'guided', version: 1, outline: null };
            var cid = c.scene.add(spec);
            var ti = c.scene.layers().findIndex(function (x) { return x.id === textId; });
            c.scene.order(cid, ti + 1);
          }
        });
        c.closeModal();
        c.scene.select([textId]);
        if (c.markDirty) c.markDirty();
        c.toast(editing ? 'Text behind updated.' : 'Your words now sit behind the subject. Select them any time to edit.', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
      }).catch(function () {
        go.disabled = false; go.classList.remove('is-busy');
        note.textContent = 'This could not be saved on this device. Try again.';
      });
    };

    requestAnimationFrame(function () { paintPhoto(); paintText(); loadFont(); });
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () { if (job.closed || !stage.isConnected) { ro.disconnect(); return; } paintPhoto(); paintText(); }); ro.observe(stage); }
    detect();
    return { state: function () { return job.state; } };
  }
  /* No photo yet: the photos on this page to choose from, or add one. */
  function pickPhoto(c) {
    var ls = c.scene.layers().filter(function (l) { return l.type === 'image' && l.src && !l.model3d && !isSubjectCopy(l); });
    var box = c.h('<div class="sxtb-pick"><p class="sxtb-pick-lead">Pick a photo first. The words go behind the person, pet or object in it.</p><div class="sxtb-pick-grid" role="group" aria-label="Photos on this page"></div><p class="sxtb-privacy">Your photo never leaves this device.</p></div>');
    var grid = box.querySelector('.sxtb-pick-grid');
    ls.slice().reverse().slice(0, 12).forEach(function (l, i) {
      var b = c.h('<button type="button" class="sxtb-pick-item"><canvas aria-hidden="true"></canvas><span>' + c.esc(l.name || ('Photo ' + (i + 1))) + '</span></button>');
      var m = c.mem[l.src], cv = b.firstChild;
      if (m && m.canvas) { var s = 160 / Math.max(m.canvas.width, m.canvas.height); cv.width = Math.max(1, Math.round(m.canvas.width * s)); cv.height = Math.max(1, Math.round(m.canvas.height * s)); cv.getContext('2d').drawImage(m.canvas, 0, 0, cv.width, cv.height); }
      b.onclick = function () { c.scene.select([l.id]); openDialog(c, l.id); };
      grid.appendChild(b);
    });
    if (!ls.length) grid.outerHTML = '<p class="sxtb-pick-none">There is no photo on this page yet.</p>';
    c.openModal('Text behind <em>subject</em>', box);
    var foot = c.modalFoot();
    if (foot) {
      foot.innerHTML = '';
      var cancel = c.h('<button type="button" class="btn">Cancel</button>');
      var add = c.h('<button type="button" class="btn btn-primary">' + c.ic('image') + '<span>Add a photo</span></button>');
      cancel.onclick = function () { c.closeModal(); };
      add.onclick = function () { c.closeModal(); c.cmd('addPhoto'); };
      foot.appendChild(cancel); foot.appendChild(add);
    }
    return null;
  }
  CMDS.textBehindOpen = function (c, id) { return openDialog(c, typeof id === 'string' && id ? id : null); };

  (H.textEffects = H.textEffects || []).push(function (c, body, ids, l) { posterType(c, body, ids, l); });
  P._textFx = { posterType: posterType, textBehind: textBehind, photoUnder: photoUnder, openDialog: openDialog, behindPair: behindPair };
  LE.studioTextFx = { textBehind: function (id, opts) { return textBehind(window.LEStudio, id, opts); }, photoUnder: function (id) { var c = window.LEStudio; return photoUnder(c, c.L(id)); },
    open: function (id) { return openDialog(window.LEStudio, id || null); }, behindPair: function (id) { var c = window.LEStudio; var p = behindPair(c, c.L(id)); return p ? { copy: p.copy.id, photo: p.photo && p.photo.id, text: p.text.id } : null; } };
})();
