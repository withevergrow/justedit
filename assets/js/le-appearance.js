/* JustEdit appearance picker: theme cards with live miniatures, Light / Dark / Auto, and the Appearance sheet.
   Loaded on first use by LE.appearance.load() (app.js keeps only the tiny core that applies the choice). */
(function () {
  'use strict';
  var LEX = window.LE, A = LEX && LEX.appearance;
  if (!A || A.picker) return;
  var SKINS = A.skins;
  A.picker = function (opts) {
      opts = opts || {};
      var wrap = document.createElement('div');
      wrap.className = 'ap';
      function draw() {
        var st = LEX.appearance.state();
        var hc = window.matchMedia && matchMedia('(prefers-contrast: more)').matches && st.skin !== 'contrast';
        wrap.innerHTML =
          '<div class="ap-mode seg" role="group" aria-label="Light or dark" data-i18n-attr="aria-label:appearance.modeLabel" data-le-help="theme-mode">' +
            [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']].map(function (m) { return '<button type="button" data-ap-mode="' + m[0] + '" aria-pressed="' + (st.mode === m[0]) + '" data-i18n="appearance.' + m[0] + '">' + m[1] + '</button>'; }).join('') +
          '</div>' +
          (hc ? '<p class="ap-hint">This device asks for more contrast. <button type="button" class="btn-link" data-ap-skin="contrast">Try Contrast</button></p>' : '') +
          '<div class="ap-grid" role="radiogroup" aria-label="Theme" data-i18n-attr="aria-label:appearance.theme">' +
            SKINS.map(function (k) {
              return '<button type="button" class="ap-card" role="radio" aria-checked="' + (st.skin === k.id) + '" data-ap-skin="' + k.id + '" data-le-help="theme-' + k.id + '">' +
                /* A miniature of the editor in the theme's own tokens: title bar, rail, panel (title, text, segmented control,
                   primary button) and the canvas with a floating toolbar (assets/css/le-skins.css, section 4). */
                '<span class="ap-prev ap-mock" data-skin-preview="' + k.id + '" aria-hidden="true"><i class="ap-bar"><i></i><i></i><i></i></i>' +
                  '<i class="ap-rail"><i></i><i></i><i></i><i></i></i>' +
                  '<i class="ap-panel"><b class="ap-title">Aa</b><i class="ap-line"></i><i class="ap-line ap-short"></i><i class="ap-seg"><i></i><i></i></i><i class="ap-pri"></i></i>' +
                  '<i class="ap-canvas"><i class="ap-hud"></i><i class="ap-art"></i></i></span>' +
                '<span class="ap-name">' + k.name + '</span><small>' + k.note + '</small></button>';
            }).join('') +
          '</div>';
        if (window.IT && IT.tr) IT.tr(wrap);
      }
      draw();
      wrap.addEventListener('click', function (e) {
        var m = e.target.closest('[data-ap-mode]'), k = e.target.closest('[data-ap-skin]');
        if (m) LEX.appearance.setMode(m.getAttribute('data-ap-mode'));
        else if (k) LEX.appearance.setSkin(k.getAttribute('data-ap-skin'));
        else return;
        draw();
        var again = wrap.querySelector(m ? '[data-ap-mode="' + m.getAttribute('data-ap-mode') + '"]' : '[data-ap-skin="' + k.getAttribute('data-ap-skin') + '"].ap-card');
        if (again) again.focus();
        if (opts.onChange) opts.onChange();
      });
      return wrap;
  };
  A.open = function () {
      var d = document.getElementById('le-appearance');
      if (!d) {
        d = document.createElement('dialog');
        d.id = 'le-appearance';
        d.className = 'le-dialog le-appear';
        d.setAttribute('aria-labelledby', 'le-appearance-title');
        d.innerHTML = '<div class="ap-head"><h2 id="le-appearance-title" data-i18n="appearance.title">Appearance</h2><button type="button" class="le-icon" data-ap-close aria-label="Close" data-i18n-attr="aria-label:btn.close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
        d.appendChild(LEX.appearance.picker());
        /* The language picker (docs/I18N.md): the runtime loads the first time this dialog opens. */
        var lang = document.createElement('div');
        lang.className = 'ap-lang';
        d.appendChild(lang);
        if (window.IT && IT.loadI18n) IT.loadI18n(function () {
          if (window.LE && LE.i18n) { LE.i18n.mountPicker(lang); IT.tr(d); }
        });
        d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-ap-close]')) d.close(); });
        document.body.appendChild(d);
      }
      if (d.open) return;
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      if (window.IT && IT.sheet) IT.sheet(d, { mq: '(max-width: 559px)', head: '.ap-head', scrolls: true, close: function () { d.close(); } });   /* a phone: grip and drag */
      var on = d.querySelector('.ap-card[aria-checked="true"]');
      if (on) on.focus();
    };
})();
