/* JustEdit: resize the studios' side panel (Design Studio #sx-panel, PDF Studio #ps-panel). Loaded on demand by the
   loader maps once the page is interactive; the saved width is applied before the first paint by the studio itself.

   A handle on the panel's right edge (role="separator"): drag it, or focus it and use the arrow keys (Shift for bigger
   steps, Home / End for the smallest and largest width). Double-click or Enter returns to the default width. Dragging well
   past the smallest width closes the panel, as in most design tools.

   One width for every panel, remembered on this device (localStorage "le-panel-w" / "le-ps-panel-w"). Not one per panel:
   a width that changed with every rail button would move the canvas each time a person switches tools, which is the jump
   people notice most. One width keeps the canvas still; a person who wants a wider Text panel gets a wider Elements
   panel too, which is what they want for browsing anyway. Panel contents reflow through container queries
   (le-panelkit.css), so every width from the smallest to the largest is a designed state. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.panelResize) return;
  var d = document;
  var KINDS = {
    photo: { panel: 'sx-panel', root: function () { return d.getElementById('sx'); }, prop: '--panel-w', key: 'le-panel-w', def: 344, min: 300, max: 600, minWin: 768, keep: 560,
      close: function () { var b = d.querySelector('#sx-panel-head [data-cmd="closePanel"]'); if (b) b.click(); } },
    pdf: { panel: 'ps-panel', root: function () { return d.querySelector('.ps-app'); }, prop: '--ps-panel-w', key: 'le-ps-panel-w', def: 320, min: 280, max: 560, minWin: 1024, keep: 640,
      close: function () { if (global.PS && PS.openPanel) PS.openPanel(''); } }
  };
  var CLOSE_PAST = 88;   /* px below the smallest width that closes the panel on release */

  function get(k) { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } }
  function put(k, v) { try { if (v) localStorage.setItem(k, String(v)); else localStorage.removeItem(k); } catch (e) {} }

  function Resizer(kind) {
    var c = KINDS[kind];
    var panel = d.getElementById(c.panel), root = c.root();
    if (!panel || !root || panel.querySelector(':scope > .le-resize')) return null;
    var h = d.createElement('div');
    h.className = 'le-resize';
    h.setAttribute('role', 'separator');
    h.setAttribute('aria-orientation', 'vertical');
    h.setAttribute('aria-label', 'Panel width');
    h.setAttribute('aria-controls', c.panel);
    h.setAttribute('tabindex', '0');
    h.title = 'Drag to resize. Double-click to reset.';
    h.innerHTML = '<i aria-hidden="true"></i>';
    panel.appendChild(h);

    function lim() {
      var max = Math.min(c.max, Math.max(c.min, global.innerWidth - c.keep));
      return { min: c.min, max: max };
    }
    function current() { return Math.round(panel.getBoundingClientRect().width) || c.def; }
    function clamp(w) { var l = lim(); return Math.round(Math.max(l.min, Math.min(l.max, w))); }
    function apply(w, save) {
      if (w == null) root.style.removeProperty(c.prop);
      else root.style.setProperty(c.prop, w + 'px');
      if (save) put(c.key, w);
      sync(w == null ? null : w);
    }
    function sync(w) {
      var l = lim();
      h.setAttribute('aria-valuemin', l.min);
      h.setAttribute('aria-valuemax', l.max);
      h.setAttribute('aria-valuenow', w == null ? current() : w);
      h.setAttribute('aria-valuetext', (w == null ? current() : w) + ' pixels wide');
    }
    function settle() {
      /* The canvas refits on its own (a ResizeObserver on the stage); listeners that only watch the window hear it too. */
      try { global.dispatchEvent(new Event('resize')); } catch (e) {}
      try { panel.dispatchEvent(new CustomEvent('le-panel-resize', { bubbles: true, detail: { width: current() } })); } catch (e) {}
    }

    /* Pointer: the panel follows the pointer one frame at a time. */
    var drag = null, raf = 0;
    h.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || global.innerWidth < c.minWin) return;
      e.preventDefault();
      drag = { x: e.clientX, w: current(), id: e.pointerId, next: null, moved: false };
      try { h.setPointerCapture(e.pointerId); } catch (er) {}
      h.classList.add('is-drag');
      d.documentElement.classList.add('le-resizing');
    });
    h.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var raw = drag.w + (e.clientX - drag.x);
      if (Math.abs(e.clientX - drag.x) > 2) drag.moved = true;
      drag.raw = raw;
      drag.next = clamp(raw);
      panel.classList.toggle('le-will-close', raw < c.min - CLOSE_PAST);
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (drag && drag.next != null) apply(drag.next, false); });
    });
    function end(e, cancel) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var dg = drag;
      drag = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      h.classList.remove('is-drag');
      panel.classList.remove('le-will-close');
      d.documentElement.classList.remove('le-resizing');
      if (cancel) { apply(dg.w, false); return; }
      if (!dg.moved) return;
      if (dg.raw < c.min - CLOSE_PAST) { apply(dg.w, false); c.close(); settle(); return; }
      apply(dg.next != null ? dg.next : dg.w, true);
      settle();
    }
    h.addEventListener('pointerup', function (e) { end(e, false); });
    h.addEventListener('pointercancel', function (e) { end(e, true); });
    h.addEventListener('lostpointercapture', function (e) { if (drag) end(e, false); });
    h.addEventListener('dblclick', function () { reset(); });
    function reset() { apply(null, false); put(c.key, 0); sync(null); settle(); }
    h.addEventListener('keydown', function (e) {
      if (drag && e.key === 'Escape') { end({ pointerId: drag.id }, true); return; }
      var step = e.shiftKey ? 64 : 16, w = current(), next = null;
      if (e.key === 'ArrowLeft') next = w - step;
      else if (e.key === 'ArrowRight') next = w + step;
      else if (e.key === 'Home') next = lim().min;
      else if (e.key === 'End') next = lim().max;
      else if (e.key === 'Enter') { e.preventDefault(); reset(); return; }
      else return;
      e.preventDefault();
      e.stopPropagation();
      apply(clamp(next), true);
      settle();
    });
    /* A smaller window: the saved width shrinks with it (and grows back up to what was saved). */
    var onWin = function () {
      var saved = get(c.key);
      if (!saved) { sync(null); return; }
      var w = clamp(saved);
      if (root.style.getPropertyValue(c.prop) !== w + 'px') apply(w, false); else sync(w);
    };
    global.addEventListener('resize', function () { if (!drag) onWin(); });
    sync(get(c.key) ? clamp(get(c.key)) : null);
    return { handle: h, reset: reset, set: function (w) { apply(clamp(w), true); settle(); }, width: current, limits: lim };
  }

  var made = {};
  function init() {
    if (d.getElementById('sx-panel') && !made.photo) made.photo = Resizer('photo');
    if (d.getElementById('ps-panel') && !made.pdf) made.pdf = Resizer('pdf');
    return made;
  }
  LE.panelResize = { init: init, kinds: KINDS, get photo() { return made.photo; }, get pdf() { return made.pdf; } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(window);
