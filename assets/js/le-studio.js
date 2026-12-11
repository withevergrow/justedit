/* JustEdit Design Studio: a live, layered design editor on LE.Scene. Originals are never changed. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.Scene || !LE.project) return;
  var PANELS = window.LEStudioPanels || {};
  var HOOKS = PANELS._hooks = PANELS._hooks || {};
  function fire(name, a, b) {
    var out;
    (HOOKS[name] || []).forEach(function (f) {
      try { var r = f(ctx, a, b); if (r) out = r; } catch (err) { console.error(err); }
    });
    return out;
  }
  /* For hooks where every module contributes markup (toolbar-add): all non-empty strings, in registration order. */
  function fireAll(name, a, b) {
    var out = '';
    (HOOKS[name] || []).forEach(function (f) {
      try { var r = f(ctx, a, b); if (typeof r === 'string') out += r; } catch (err) { console.error(err); }
    });
    return out;
  }

  function byId(id) { return document.getElementById(id); }
  var root = byId('sx');
  var E = {
    head: byId('sx-head'), rail: byId('sx-rail'), panel: byId('sx-panel'), panelHead: byId('sx-panel-head'), panelBody: byId('sx-panel-body'),
    grip: byId('sx-grip'), main: byId('sx-main'), tool: byId('sx-tool'), stage: byId('sx-stage'), sceneEl: byId('sx-scene'), mini: byId('sx-mini'),
    bar: byId('sx-bar'), pick: byId('sx-pick'), drop: byId('sx-drop'), start: byId('sx-start'), foot: byId('sx-foot'), tabs: byId('sx-tabs'),
    pop: byId('sx-pop'), modal: byId('sx-modal'), toast: byId('sx-toast'), file: byId('sx-file'), fileProject: byId('sx-file-project'),
    fileRecipe: byId('sx-file-recipe'), fileBatch: byId('sx-file-batch')
  };
  /* The side panel's width, as the person last dragged it (le-panel-resize.js), before the first panel draws. */
  try { var savedPw = +localStorage.getItem('le-panel-w'); if (root && savedPw >= 280 && savedPw <= 720 && innerWidth >= 768) root.style.setProperty('--panel-w', Math.min(savedPw, Math.max(300, innerWidth - 560)) + 'px'); } catch (e) {}

  /* ---------- Icons ---------- */
  var I = {
    corner: '<path d="M4 20v-8a8 8 0 0 1 8-8h8"/>',
    link: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1.3 1.3"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1.3-1.3"/>',
    unlink: '<path d="M15.5 12.5L19 9a4.2 4.2 0 0 0-6-6l-1.3 1.3M8.5 11.5L5 15a4.2 4.2 0 0 0 6 6l1.3-1.3"/><path d="M4 4l16 16"/>',
    design:'<rect x="3" y="3" width="18" height="7" rx="1.6"/><rect x="3" y="13" width="8" height="8" rx="1.6"/><rect x="14" y="13" width="7" height="8" rx="1.6"/>',
    elements: '<circle cx="7.5" cy="7.5" r="4"/><rect x="13" y="13" width="8" height="8" rx="1.6"/><path d="M17 3.5l3.8 6.5h-7.6z"/><path d="M4 20l3.5-6 3.5 6z"/>',
    text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
    uploads: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    draw: '<path d="M4 20l1.2-4.4L16.6 4.2a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.4 18.8z"/><path d="M14.5 6.3l3.2 3.2"/>',
    adjust: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    filters: '<circle cx="9" cy="9.5" r="5.5"/><circle cx="15" cy="9.5" r="5.5"/><circle cx="12" cy="14.5" r="5.5"/>',
    background: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15.5l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8" r="1.5"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
    recipes: '<path d="M6 3h9l3 3v15H6z"/><path d="M15 3v3h3M9 11h6M9 15h4"/>',
    projects: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
    apps: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="3.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 20h14"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7"/><path d="M10 11v6M14 11v6M5.5 7l.9 12.1A2 2 0 0 0 8.4 21h7.2a2 2 0 0 0 2-1.9L18.5 7"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/>',
    pin: '<path d="M9 4h6l-1 6 3 3v1.5H7V13l3-3-1-6z"/><path d="M12 14.5V20"/>',
    more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.8M6.5 6.8C4 8.5 2.5 12 2.5 12S6 18.5 12 18.5c1.9 0 3.5-.6 4.9-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    crop: '<path d="M6.5 2.5v13a2 2 0 0 0 2 2h13"/><path d="M17.5 21.5v-13a2 2 0 0 0-2-2h-13"/>',
    flip: '<path d="M12 3v18"/><path d="M8.5 7.5L3.5 12l5 4.5zM15.5 7.5l5 4.5-5 4.5z"/>',
    flipV: '<path d="M3 12h18"/><path d="M7.5 8.5L12 3.5l4.5 5zM7.5 15.5l4.5 5 4.5-5z"/>',
    rotate: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8"/><path d="M20.5 3.5V8H16"/>',
    opacity: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 7h5.6M12 11h8.4M12 15h7.7M12 19h3.5"/>',
    position: '<rect x="3.5" y="3.5" width="11" height="11" rx="2.5"/><path d="M9.5 20.5h9a2 2 0 0 0 2-2v-9"/>',
    group: '<rect x="3" y="3" width="18" height="18" rx="3" stroke-dasharray="3 3"/><rect x="7" y="7" width="5" height="5" rx="1"/><rect x="12" y="12" width="5" height="5" rx="1"/>',
    ungroup: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/><path d="M15 3.5h3.5a2 2 0 0 1 2 2V9M9 20.5H5.5a2 2 0 0 1-2-2V15"/>',
    alignL: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    alignC: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    alignR: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    bold: '<path d="M7 4.5h6.2a3.7 3.7 0 0 1 0 7.5H7zM7 12h7.3a3.8 3.8 0 0 1 0 7.5H7z"/>',
    italic: '<path d="M19 4.5h-8M13 19.5H5M15 4.5l-6 15"/>',
    underline: '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20.5h14"/>',
    strike: '<path d="M16.5 6.5A4.5 4.5 0 0 0 12 4C9.5 4 8 5.5 8 7.4c0 1.7 1.2 2.7 3 3.4M7.5 17a4.8 4.8 0 0 0 4.5 3c2.7 0 4.5-1.5 4.5-3.6 0-1.1-.4-1.9-1.1-2.6M4 12h16"/>',
    upper: '<path d="M3 18l4-11 4 11M4.6 14h4.8M14 18V7h3.4a2.7 2.7 0 0 1 0 5.4H14M14 12.4h4a2.8 2.8 0 0 1 0 5.6h-4"/>',
    list: '<path d="M9.5 6h11M9.5 12h11M9.5 18h11"/><circle cx="4.8" cy="6" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="18" r="1.1"/>',
    spacing: '<path d="M4 4v16M20 4v16M8 12h8M10.5 9L8 12l2.5 3M13.5 9l2.5 3-2.5 3"/>',
    sparkle: '<path d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    animate: '<path d="M5 18.5c3.2-.4 5.4-2.2 6.6-5.4"/><path d="M3.5 13.5c2-.3 3.5-1.3 4.4-3"/><path d="M13 4.5v11l8-5.5z"/>',   /* Animate (le-studio-animate.js) */
    image: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 15.5L16.5 11 7 19"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    back: '<path d="M14.5 18l-6-6 6-6"/>',
    chev: '<path d="M7 10l5 5 5-5"/>',
    right: '<path d="M9.5 6l6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    fit: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
    gauge: '<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13" r="1.2"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5M12 7.5V12l3 2"/>',
    compare: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 2.5v19"/><path d="M3 15l4.5-4 4.5 4" />',
    pipette: '<path d="M14.5 4.5l5 5M16.8 2.2a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L19 10l-5-5zM14 7.5l-9 9V20h3.5l9-9"/>',
    replace: '<path d="M4 7.5h12.5l-3-3M20 16.5H7.5l3 3"/>',
    reset: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
    front: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5" fill="currentColor" fill-opacity=".18"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
    back2: '<rect x="3.5" y="3.5" width="12" height="12" rx="2.5" fill="currentColor" fill-opacity=".18"/><path d="M8.5 15.5V18a2.5 2.5 0 0 0 2.5 2.5h7a2.5 2.5 0 0 0 2.5-2.5v-7A2.5 2.5 0 0 0 18 8.5h-2.5"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5V18a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18v-5.5"/>',
    clip: '<rect x="6" y="4.5" width="12" height="16.5" rx="2.5"/><path d="M9 4.5V3h6v1.5"/>',
    pages: '<rect x="4" y="3" width="12" height="15" rx="2"/><path d="M8.5 21H18a2 2 0 0 0 2-2V7.5"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 2-2 0-1.3-1-1.6-1-2.8 0-1 .8-1.7 1.8-1.7H17a3.5 3.5 0 0 0 3.5-3.5c0-3.9-3.8-7-8.5-7z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.5" r="1.1"/><circle cx="14.5" cy="7.5" r="1.1"/>',
    resize: '<path d="M14.5 3.5h6v6M9.5 20.5h-6v-6M20.5 3.5l-7 7M3.5 20.5l7-7"/>',
    pen: '<path d="M4 20l1.2-4.4L16.6 4.2a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.4 18.8z"/>',
    marker: '<path d="M14.5 3.5l6 6-8.5 8.5-6-6zM6 12l-2.5 8.5L12 18"/>',
    highlighter: '<path d="M9 11l-6 6v3.5h8.5l3-3M21.5 11.5l-4.6 4.6a2 2 0 0 1-2.8 0L8 10a2 2 0 0 1 0-2.8l4.6-4.6"/>',
    eraser: '<path d="M7 20.5h11M4.8 14.6l9.5-10.1a1.8 1.8 0 0 1 2.6 0l3 3a1.8 1.8 0 0 1 0 2.6L11.2 20.5H8.2z"/>',
    hand: '<path d="M7.5 11.5V6a1.5 1.5 0 0 1 3 0v5M10.5 10V4.5a1.5 1.5 0 0 1 3 0V10M13.5 10V5.5a1.5 1.5 0 0 1 3 0V12M16.5 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7l-2.6-4a1.5 1.5 0 0 1 2.5-1.7l1.1 1.4"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8h.01"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    alL: '<path d="M4 3v18M8 7h11v4H8zM8 13h7v4H8z"/>', alC: '<path d="M12 3v18M6 7h12v4H6zM8 13h8v4H8z"/>', alR: '<path d="M20 3v18M5 7h11v4H5zM9 13h7v4H9z"/>',
    alT: '<path d="M3 4h18M7 8v11h4V8zM13 8v7h4V8z"/>', alM: '<path d="M3 12h18M7 6v12h4V6zM13 8v8h4V8z"/>', alB: '<path d="M3 20h18M7 5v11h4V5zM13 9v7h4V9z"/>',
    distH: '<path d="M4 3v18M20 3v18M9.5 7.5h5v9h-5z"/>', distV: '<path d="M3 4h18M3 20h18M7.5 9.5h9v5h-9z"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    wand: '<path d="M15 4V2.5M15 9.5V8M11.5 6H10M20 6h-1.5M17.5 3.5l1-1M17.5 8.5l1 1M12.5 3.5l-1-1M3.5 20.5l11-11 1.5 1.5-11 11z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    upscale: '<path d="M4 20V4h16"/><path d="M8 16l8-8M11 8h5v5"/>',
    stamp: '<path d="M9 13V9.5a3 3 0 1 1 6 0V13M5 13h14v4H5zM6.5 20.5h11"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    meme: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 8h10M7 16h10"/>',
    metadata: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 9.5h4M7 13h7M15.5 9.5h2"/>',
    batch: '<rect x="7" y="7" width="13" height="13" rx="2.5"/><path d="M4 16.5V6.5A2.5 2.5 0 0 1 6.5 4h10"/>',
    sheet: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9h17M3.5 15h17M9 3.5v17M15 3.5v17"/>',
    save: '<path d="M5 3.5h11l3.5 3.5v12A1.5 1.5 0 0 1 18 20.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M8 3.5v5h7v-5M8 20.5v-6h8v6"/>',
    cloudOff: '<path d="M3 3l18 18M7 7a5.5 5.5 0 0 0 0 11h10a3.5 3.5 0 0 0 1.4-.3M10.5 5.6A6 6 0 0 1 17.3 10 3.5 3.5 0 0 1 20.6 15"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    frame: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><rect x="7.5" y="7.5" width="9" height="9" rx="4.5"/>',
    line: '<path d="M4 20L20 4"/>',
    emoji: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    shapes: '<circle cx="8" cy="8" r="4.5"/><rect x="11.5" y="11.5" width="9" height="9" rx="1.5"/>',
    brush: '<path d="M14.5 3.5l6 6-7 7-6-6z"/><path d="M7.5 10.5L5 13a3 3 0 0 0 0 4.2l1.8 1.8A3 3 0 0 0 11 19l2.5-2.5"/>',
    ruler: '<path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7 12l2 2M9.5 9.5l1.5 1.5M12 7l2 2M14.5 4.5l1.5 1.5"/>',
    magnet: '<path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0z"/><path d="M5 8h4M15 8h4"/>',
    qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 20.5h2"/>',
    swap: '<path d="M7 4.5L3.5 8 7 11.5M3.5 8h13M17 12.5l3.5 3.5-3.5 3.5M20.5 16h-13"/>',
    brand: '<path d="M12 3.5l2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 15.4l-4.6 2.4.9-5.2-3.8-3.6 5.2-.8z"/><path d="M5 21h14"/>',
    effect: '<path d="M4 18c3-1 4-4 4-8M8 10c0 4 2.5 7 6 8M14 18c3.5 0 6-3 6-7"/><circle cx="8" cy="6" r="2"/><circle cx="18" cy="7" r="2"/>',
    chart: '<path d="M4 20V4M4 20h16"/><rect x="7" y="11" width="3" height="6" rx=".8"/><rect x="12" y="7" width="3" height="10" rx=".8"/><rect x="17" y="13" width="3" height="4" rx=".8"/>',
    present: '<rect x="3" y="4" width="18" height="12.5" rx="1.8"/><path d="M12 16.5V20M8.5 20h7"/><path d="M10.5 7.8v5l4-2.5z"/>'   /* Present (le-studio-present.js) */
  };
  function ic(name, cls) {
    return '<svg class="sx-ic' + (cls ? ' ' + cls : '') + '" data-icon="' + (I[name] ? name : 'info') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[name] || I.info) + '</svg>';
  }

  /* ---------- Small helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function h(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstChild; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  /* iPhone and iPad zoom the whole page when a field with small letters gets the focus (words typed on the canvas are as
     small as they look there), and leave it zoomed: the toolbars are then half off the screen, and the canvas, which keeps
     two fingers for itself, cannot zoom the page back. With maximum-scale iOS skips that zoom; a person's own pinch is not
     affected by it there (other browsers do not zoom a field, so they are left alone). */
  (function () {
    var m = document.querySelector('meta[name="viewport"]'), ua = navigator.userAgent;
    if (m && (/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) && !/maximum-scale/.test(m.content)) m.content += ',maximum-scale=1';
  })();
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function r6(n) { return Math.round(n * 1e6) / 1e6; }
  function fmtBytes(b) { return LE.formatBytes ? LE.formatBytes(b) : Math.round(b / 1024) + ' KB'; }
  function mq(q) { return window.matchMedia ? window.matchMedia(q).matches : false; }
  function isPhone() { return mq('(max-width: 767px)'); }
  function isTablet() { return mq('(min-width: 768px) and (max-width: 1023px)'); }
  function reduced() { return mq('(prefers-reduced-motion: reduce)'); }
  /* Info tips: the small "i" beside options (le-panelux.js). On unless the person turns them off (app menu or Settings).
     One attribute on <html> (data-le-tips="off") hides every "i" by CSS, so panels drawn later follow on their own.
     The PDF Studio reads the same key (le-panelux.js init). */
  var TIPS_KEY = 'le-help-tips';
  function tipsOn() { try { return localStorage.getItem(TIPS_KEY) !== '0'; } catch (e) { return true; } }
  function applyTips(on) { if (on) document.documentElement.removeAttribute('data-le-tips'); else document.documentElement.setAttribute('data-le-tips', 'off'); }
  function setTips(on) {
    on = !!on;
    try { if (on) localStorage.removeItem(TIPS_KEY); else localStorage.setItem(TIPS_KEY, '0'); } catch (e) {}
    applyTips(on);
    try { window.dispatchEvent(new CustomEvent('le-tips', { detail: { on: on } })); } catch (e) {}
  }
  applyTips(tipsOn());
  /* Touch-first copy: "Double-tap" on a touchscreen, "Double-click" with a mouse. */
  function coarse() { return mq('(pointer: coarse)') || (mq('(hover: none)') && 'ontouchstart' in window); }
  function say(mouse, touch) { return coarse() ? touch : mouse; }
  function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  function newId(p) { return (p || 'l') + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- Constants ---------- */
  /* ---------- Information architecture (docs/research/UI-REDESIGN-SPEC-2026-11.md §5, WP1) ----------
     The rail: eight items in three groups (add · change · more) and Layers pinned at the bottom. [id, label, icon, group].
     Projects, Recipes, Fields, Uploads, Adjust, Filters and Design are no longer rail items; their panels stay, and every
     old id still opens (RAIL_HOME below, TOOL_MAP at the end of the file). */
  var RAIL = [
    ['templates', 'Templates', 'design', 'add'], ['elements', 'Elements', 'elements', 'add'], ['text', 'Text', 'text', 'add'], ['photos', 'Photos', 'image', 'add'],
    ['background', 'Background', 'background', 'change'], ['photo', 'Edit photo', 'adjust', 'change'], ['draw', 'Draw', 'draw', 'change'],
    ['apps', 'Apps', 'apps', 'more'],
    ['layers', 'Layers', 'layers', 'pin']
  ];
  /* A rail id with no panel of its own (yet: WP3 / WP4 may register PANELS.templates, .photos or .photo) opens its home:
     the panel that holds that job today, on the right tab. Returns [panel id, opts]. */
  var PHOTO_TABS = [['adjust', 'Adjust', 'adjust'], ['filters', 'Filters', 'filters'], ['looks', 'Looks', 'recipes']];   /* Edit photo: [tab, label, panel] */
  var RAIL_HOME = {
    templates: function (o) { return ['design', Object.assign({}, o, { tab: o.tab && o.tab !== 'gallery' && o.tab !== 'layouts' ? o.tab : o.tab === 'layouts' ? 'templates' : 'gallery' })]; },
    photos: function (o) { return ['uploads', Object.assign({}, o, { tab: o.tab === 'free' || o.tab === 'stock' ? 'stock' : 'device' })]; },
    photo: function (o) {
      var t = o.tab || lsGet('le-studio-photo-tab', 'adjust');
      var p = PHOTO_TABS.filter(function (x) { return x[0] === t; })[0] || PHOTO_TABS[0];
      var rest = Object.assign({}, o); delete rest.tab;
      return [p[2], rest];
    }
  };
  /* Apps that are panels of their own: the Apps tile opens the panel, and its Back returns to Apps. */
  var APP_PANELS = { fields: 'fields', bulk: 'bulk', privacy: 'redact', redact: 'redact', brand: 'brand' };
  /* Which rail item a panel lives under (that rail button shows pressed). Resize and Earlier sizes have no rail home. */
  function homeOf(id, o) {
    o = o || {};
    if (!id) return null;
    if (id === 'design') return o.tab === 'sizes' || o.tab === 'history' ? null : 'templates';
    return { uploads: 'photos', fonts: 'text', adjust: 'photo', filters: 'photo', recipes: 'photo', cutout: 'background', fields: 'apps', bulk: 'apps', chart: 'apps', redact: 'apps', brand: 'apps' }[id] || id;
  }
  /* Panel titles in the new names (§5.6); a panel's own spec.title is used for everything else. */
  function shellTitle(id, o) {
    o = o || {};
    if (id === 'design') return o.tab === 'sizes' ? 'Resize' : o.tab === 'history' ? 'Earlier sizes' : 'Templates';
    if (id === 'adjust' || id === 'filters' || id === 'recipes') return 'Edit photo';
    if (id === 'layers') return o.tab === 'arrange' ? 'Position' : 'Layers';
    return { uploads: 'Photos', settings: 'Settings', fields: 'Fill from a list' }[id] || null;
  }
  var SIZES = [
    { id: 'ig-post', group: 'Social', name: 'Instagram post', w: 1080, h: 1080 },
    { id: 'ig-portrait', group: 'Social', name: 'Instagram portrait', w: 1080, h: 1350 },
    { id: 'ig-story', group: 'Social', name: 'Story / Reel', w: 1080, h: 1920 },
    { id: 'yt-thumb', group: 'Social', name: 'YouTube thumbnail', w: 1280, h: 720 },
    { id: 'fb-post', group: 'Social', name: 'Facebook post', w: 1200, h: 630 },
    { id: 'fb-cover', group: 'Social', name: 'Facebook cover', w: 1640, h: 624 },
    { id: 'li-post', group: 'Social', name: 'LinkedIn post', w: 1200, h: 1200 },
    { id: 'li-banner', group: 'Social', name: 'LinkedIn banner', w: 1584, h: 396 },
    { id: 'x-post', group: 'Social', name: 'X post', w: 1600, h: 900 },
    { id: 'x-header', group: 'Social', name: 'X header', w: 1500, h: 500 },
    { id: 'pin', group: 'Social', name: 'Pinterest pin', w: 1000, h: 1500 },
    { id: 'a4', group: 'Print', name: 'A4 poster', w: 2480, h: 3508 },
    { id: 'letter', group: 'Print', name: 'US Letter', w: 2550, h: 3300 },
    { id: 'card', group: 'Print', name: 'Business card', w: 1050, h: 600 },
    { id: 'slide', group: 'Screen', name: 'Presentation 16:9', w: 1920, h: 1080 },
    { id: 'wall', group: 'Screen', name: 'Phone wallpaper', w: 1170, h: 2532 },
    /* Named the way people ask for them (roadmap item 22; sources in docs/SITE.md "Platform sizes"). */
    { id: 'wa-status', group: 'Chat and local', name: 'WhatsApp Status', w: 1080, h: 1920 },
    { id: 'wa-dp', group: 'Chat and local', name: 'WhatsApp DP', w: 640, h: 640 },
    { id: 'gbp-post', group: 'Chat and local', name: 'Google Business Profile post', w: 1200, h: 900 },
    { id: 'fb-event', group: 'Chat and local', name: 'Facebook event cover', w: 1920, h: 1005 },
    { id: 'ig-reel-cover', group: 'Social', name: 'Instagram Reel cover', w: 1080, h: 1920 },
    { id: 'ig-grid', group: 'Social', name: 'Instagram grid post 3:4', w: 1080, h: 1440 },
    { id: 'yt-shorts', group: 'Social', name: 'YouTube Shorts cover', w: 1080, h: 1920 },
    { id: 'yt-banner', group: 'Social', name: 'YouTube channel banner', w: 2560, h: 1440 },
    { id: 'li-carousel', group: 'Social', name: 'LinkedIn carousel slide', w: 1080, h: 1350 }
  ];
  var PALETTE = ['#17131F', '#FFFFFF', '#FBF8F3', '#6B6577', '#E6E1EC', '#000000', '#7457F0', '#2F6BFF', '#17A37A', '#F2D594', '#E2B15A', '#E0668E', '#D07A45', '#2A1A3E', '#FF4D4D', '#FFB020', '#22C55E', '#06B6D4'];
  var GRADIENTS = [
    ['#7457F0', '#E0668E', '#F2CF86'], ['#F8E3AE', '#E2B15A', '#B9832F'], ['#2F6BFF', '#7457F0'], ['#17A37A', '#2F6BFF'],
    ['#E0668E', '#D07A45'], ['#110F17', '#2A1A3E'], ['#FBF8F3', '#F2D594'], ['#06B6D4', '#3B82F6', '#8B5CF6'],
    ['#FF9A8B', '#FF6A88', '#FF99AC'], ['#0F2027', '#203A43', '#2C5364'], ['#FDFCFB', '#E2D1C3'], ['#43E97B', '#38F9D7']
  ];
  var SHADOWS = [
    ['none', 'None', null], ['soft', 'Soft', { color: 'rgba(23,19,31,.28)', blur: 24, x: 0, y: 10 }],
    ['lift', 'Lift', { color: 'rgba(23,19,31,.4)', blur: 48, x: 0, y: 24 }], ['hard', 'Hard', { color: 'rgba(23,19,31,.9)', blur: 0, x: 10, y: 10 }],
    ['glow', 'Glow', { color: 'rgba(242,213,148,.95)', blur: 36, x: 0, y: 0 }], ['neon', 'Neon', { color: 'rgba(224,102,142,1)', blur: 28, x: 0, y: 0 }]
  ];
  var ADJ = [
    ['light', 'Light', [['brightness', 'Brightness', -100, 100, 1], ['contrast', 'Contrast', -100, 100, 1], ['exposure', 'Exposure', -100, 100, 1, 0.01], ['highlights', 'Highlights', -100, 100, 1], ['shadows', 'Shadows', -100, 100, 1]]],
    ['color', 'Color', [['saturation', 'Saturation', -100, 100, 1], ['vibrance', 'Vibrance', -100, 100, 1], ['warmth', 'Warmth', -60, 60, 1], ['tint', 'Tint', -60, 60, 1], ['hue', 'Hue', -180, 180, 1]]],
    ['texture', 'Texture', [['sharpness', 'Sharpness', 0, 100, 1], ['blur', 'Blur', 0, 40, 1], ['vignette', 'Vignette', 0, 100, 1, 0.01], ['grain', 'Grain', 0, 100, 1, 0.5]]]
  ];
  var MAX_EDGE = { older: 4096, modern: 8192, desktop: 16384 };

  /* ---------- State ---------- */
  var S = {
    project: null, mem: {}, baseId: null, sel: [], panel: null, panelOpts: {}, view: { zoom: 1, panX: 0, panY: 0 },
    tool: 'select', editing: false, dirty: false, silent: false, preview: null, pointer: false, autoFit: true, fitting: false,
    gesture: 0, known: {}, draw: lsGet('le-studio-draw', { mode: 'pen', color: '#17131F', width: 6, smoothing: 0.55 }),
    exportOpts: lsGet('le-studio-export', { format: 'png', quality: 0.92, scale: 1, transparent: false, pages: 'current' }),
    recentColors: lsGet('le-studio-colors', []), layerCount: 0, tbOverflow: [], railHidden: [], lastSnap: 0, saveTimer: 0, thumbs: {}, thumbKept: {}, pageThumbs: {}, chain: false, sheet: 'half', canUndo: false, canRedo: false
  };

  var scene = new LE.Scene({ el: E.sceneEl, width: 1080, height: 1080, background: { type: 'color', color: '#ffffff' } });
  scene.baseResolver = function () { return S.baseId || null; };
  /* A cut-out photo on the plain page downloads see-through (le-studio-export.js, cutoutPage). The canvas shows the
     white page with a line that says so and offers a background (le-studio-lazy.js, the cut-out bar). The checkerboard
     is for a page that is itself see-through ("Keep see-through" there sets the page colour to transparent, which is
     part of the design). scene.cutPlain: the case the bar is for. */
  scene.cutPlain = function () {
    var bg = scene._doc.background;
    if (bg && (bg.type !== 'color' || bg.spec || !/^#fff(fff)?$/i.test(bg.color || '#fff'))) return false;
    var b = baseLayer();
    if (!b || b.hidden || !b.cutout || b.cutout.enabled === false) return false;
    return !(S.exportMine && S.exportMine[(S.project ? S.project.id : '') + '|cut'] && !S.exportOpts.transparent);
  };
  if (root.classList.contains('is-start') && scene.pause) scene.pause(true);   /* nothing to draw until a design opens */
  S.scene = scene;

  function L(id) { return id ? scene.layer(id) : null; }
  function sel() { return scene.selection(); }
  function one() { var s = sel(); return s.length === 1 ? L(s[0]) : null; }
  function doc() { return scene.toJSON(); }
  function studio() { return S.project ? (S.project.meta.studio = S.project.meta.studio || {}) : {}; }
  function baseLayer() { var b = S.baseId && L(S.baseId); return b && b.type === 'image' ? b : null; }
  function targetImage() {
    var o = one();
    if (o && o.type === 'image') return o;
    if (o && o.type === 'group') return null;
    if (!sel().length) return baseLayer() || firstImage();
    return null;
  }
  function firstImage() { var ls = scene.layers(); for (var i = ls.length - 1; i >= 0; i--) if (ls[i].type === 'image') return ls[i]; return null; }
  function gesture() { return 'g' + (++S.gesture); }
  function patch(ids, p, key) {
    if (!ids) return;
    if (typeof ids === 'string') ids = [ids];
    var opts = key ? { coalesce: key } : null;
    ids.forEach(function (id) { scene.update(id, p, opts); });
  }
  function batch(fn) {
    var hist = scene._hist;
    var n = hist ? hist.undo.length : 0;
    var out = fn();
    if (hist && hist.undo.length > n + 1) hist.undo.splice(n + 1);
    if (scene._endHist) scene._endHist();
    onHistory({ canUndo: scene.canUndo(), canRedo: scene.canRedo() });
    return out;
  }
  function replaceDoc(d, history) {
    if (typeof scene.replace === 'function') { scene.replace(d, { history: !!history }); return; }
    var json = JSON.stringify(d);
    if (history) { scene._before(null); scene._restore(json, true); scene._after(); }
    else scene._restore(json, true);
  }
  /* Fit the page into the free part of the stage: a 24px inset on phones (handles and the rotate knob stay on screen), and
     room for a docked bar (size preview) when one is showing. */
  function fit() {
    S.fitting = true;
    var el = E.sceneEl, cw = el.clientWidth, ch = el.clientHeight;
    var d = scene._doc || null;
    if (scene.setView && d && cw > 8 && ch > 8) {
      var pad = isPhone() ? 24 : Math.max(16, Math.min(48, cw * 0.04));
      var top = pad, bottom = pad;
      if (E.bar && !E.bar.hidden && E.bar.offsetHeight) {
        if (isPhone()) top = Math.max(top, E.bar.offsetHeight + 16);
        else bottom = Math.max(bottom, E.bar.offsetHeight + 28);
      }
      /* the mode bar sits on the canvas, top centre: the page fits below it */
      if (MODE.bar && !MODE.bar.hidden && MODE.bar.offsetHeight) top = Math.max(top, MODE.bar.offsetTop + MODE.bar.offsetHeight + 12);
      /* tablet: the panel floats over the left of the canvas, so the page fits beside it */
      var left = pad + (isTablet() && S.panel && !E.panel.hidden ? E.panel.offsetWidth : 0);
      var aw = Math.max(8, cw - left - pad), ah = Math.max(8, ch - top - bottom);
      var z = clamp(Math.min(aw / d.width, ah / d.height), 0.05, 8);
      scene.setView(z, left + (aw - d.width * z) / 2, top + (ah - d.height * z) / 2);
    } else scene.fit();
    S.fitting = false;
    S.autoFit = true;
    if (E.chips) paintChips();
  }
  function startCrop(id) {
    var layer = scene._find ? scene._find(id) : null;
    if (layer && typeof scene._beginCrop === 'function') { scene.select([id]); scene._beginCrop(layer); return; }
    var r = scene.screenRect(id);
    if (!r) return;
    scene.select([id]);
    E.sceneEl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
  }
  function startTextEdit(id) {
    var layer = scene._find ? scene._find(id) : null;
    if (layer && typeof scene._startEdit === 'function') scene._startEdit(layer);
  }
  function keyEvent(key) { E.sceneEl.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true })); }

  /* ---------- Toast, popover, modal ---------- */
  /* Toasts sit in the free area: above the phone tab bar, toolbar and sheet, above the desktop footer, centred on the canvas. */
  /* Where the other toasts of the app sit (.toast, studio.css): one rule of a sheet of our own. As a custom property on the
     body it was inherited by the whole page, and every sheet that opened or closed restyled every element of it. */
  var toastCss = null, toastPx = 0;
  function toastRoom(px) {
    if (toastPx === px) return;
    toastPx = px;
    try {
      if (!toastCss) {
        var sh = new CSSStyleSheet();
        sh.replaceSync('.sx-body .toast { bottom: 84px; }');
        document.adoptedStyleSheets = [].slice.call(document.adoptedStyleSheets).concat([sh]);
        toastCss = sh.cssRules[0];
      }
      toastCss.style.bottom = px + 'px';
    } catch (e) { document.body.style.setProperty('--sx-free-b', px + 'px'); }   /* an older browser */
  }
  function placeToast() {
    var t = E.toast;
    var vh = innerHeight;
    var lowest = vh;
    var phone = isPhone();
    (phone ? [E.tabs, E.panel, E.tool, E.bar, E.strip] : [E.foot, E.bar, E.strip]).forEach(function (n) {
      /* the phone sheet is position: fixed (no offsetParent), so visibility is read from its boxes */
      if (!n || n.hidden || !n.getClientRects().length || getComputedStyle(n).visibility === 'hidden') return;
      var r = n.getBoundingClientRect();
      /* the half sheet is 56 % tall (spec §6.17), so the toolbar above it sits higher than before: count anything below 30 % */
      if (r.height > 0 && r.width > 0 && r.bottom > vh * 0.3 && r.top < lowest) lowest = r.top;
    });
    var free = Math.max(12, Math.round(vh - lowest + 12));
    toastRoom(free);
    document.body.classList.toggle('sx-toasting', !t.hidden);
    if (t.hidden) return;
    t.style.bottom = free + 'px';
    var sr = E.stage.getBoundingClientRect();
    t.style.left = !phone && sr.width > 0 ? Math.round(sr.left + 12) + 'px' : '';
    t.style.right = !phone && sr.width > 0 ? Math.round(innerWidth - sr.right + 12) + 'px' : '';
  }
  /* Inline confirmation (docs/UI-CRAFT.md rule 18): a minor "done" message (Downloaded, Saved, Copied, or opts.at) shows
     as a small pill next to the control the person just pressed, not in a corner toast. Toasts with an action (Undo) stay
     toasts. The last pressed control is remembered for 6 s; any other key press forgets it, so a shortcut never confirms
     next to an unrelated button. */
  var lastPress = null;
  document.addEventListener('pointerdown', function (e) { var b = e.target.closest && e.target.closest('button, [role="button"], a.btn, .sxe-row'); lastPress = b ? { el: b, at: Date.now() } : null; }, true);
  document.addEventListener('keydown', function (e) {
    var a = document.activeElement;
    lastPress = (e.key === 'Enter' || e.key === ' ') && a && a.matches && a.matches('button, [role="button"], a') ? { el: a, at: Date.now() } : null;
  }, true);
  function inlineAt(opts, msg) {
    if (opts.action || opts.corner) return null;
    var el = opts.at || (lastPress && Date.now() - lastPress.at < 6000 && (opts.done || /^(Downloaded|Saved|Copied|Link copied)\b/.test(String(msg))) ? lastPress.el : null);
    if (!el || !el.isConnected || !el.getClientRects().length) return null;
    var r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width === 0) return null;
    return r;
  }
  function confirmInline(r, msg) {
    var old = document.querySelector('.sx-ok-pill');
    if (old) old.remove();
    var p = document.createElement('div');
    p.className = 'sx-ok-pill';
    p.setAttribute('role', 'status');
    p.innerHTML = ic('check') + '<span>' + esc(msg) + '</span>';
    document.body.appendChild(p);
    var w = p.offsetWidth, hgt = p.offsetHeight;
    var x = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8);
    var y = r.top - hgt - 8 >= 8 ? r.top - hgt - 8 : r.bottom + 8;
    p.style.left = Math.round(x) + 'px';
    p.style.top = Math.round(y) + 'px';
    requestAnimationFrame(function () { p.classList.add('is-on'); });
    setTimeout(function () { p.classList.remove('is-on'); setTimeout(function () { p.remove(); }, 200); }, 1800);
  }
  function toast(msg, opts) {
    opts = opts || {};
    var t = E.toast;
    var near = inlineAt(opts, msg);
    if (near) {
      /* the corner toast stays empty and hidden; its text still names the last message (tests and the support log read it) */
      t.innerHTML = '<span>' + esc(msg) + '</span>';
      confirmInline(near, msg);
      return;
    }
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (opts.action ? '<button type="button" class="sx-toast-act">' + esc(opts.action.label) + '</button>' : '');
    t.classList.toggle('is-done', !!opts.done || /^(Downloaded|Saved|Copied)\b/.test(String(msg)));
    t.hidden = false;
    try { window.dispatchEvent(new CustomEvent('le-note', { detail: 'studio' })); } catch (e) {}   /* one message at a time (app.js) */
    placeToast();
    var turn = t._n = (t._n || 0) + 1;
    requestAnimationFrame(function () { if (t._n === turn) t.classList.add('is-on'); });
    if (opts.action) t.querySelector('button').onclick = function (e) { e.stopPropagation(); hideToast(); opts.action.fn(); };
    t.onclick = function (e) { if (!e.target.closest('button')) hideToast(); };
    t._passing = !!opts.passing;
    clearTimeout(t._t);
    t._t = setTimeout(hideToast, opts.ms || (opts.action ? 6500 : 2600));
  }
  window.addEventListener('le-note', function (e) { if (e.detail !== 'studio' && E.toast && !E.toast.hidden) hideToast(); });
  /* A word about how the page opened ("Restored your last design") goes with the first press anywhere else: it stayed for its
     six seconds over whatever menu or dialog that press opened. */
  document.addEventListener('click', function (e) { var t = E.toast; if (t && t._passing && !t.hidden && !t.contains(e.target)) { t._passing = false; hideToast(); } }, true);
  function hideToast() { E.toast._n = (E.toast._n || 0) + 1; E.toast.classList.remove('is-on'); setTimeout(function () { if (!E.toast.classList.contains('is-on')) { E.toast.hidden = true; document.body.classList.remove('sx-toasting'); } }, 240); }

  /* Popovers: menus are keyboard menus (focus moves in, arrows move, Esc or Tab returns to the button that opened them). */
  var popAnchor = null;
  function focusables(host) {
    return [].slice.call(host.querySelectorAll('button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
  }
  function openPop(anchor, content, opts) {
    opts = opts || {};
    closePop({ keepFocus: true });
    var p = E.pop;
    p.innerHTML = '';
    p.className = 'sx-pop' + (opts.cls ? ' ' + opts.cls : '');
    if (opts.title) p.appendChild(h('<div class="sx-pop-head"><strong>' + esc(opts.title) + '</strong><button type="button" class="sx-iconbtn sx-pop-x has-label" aria-label="Close" title="Close">' + ic('x') + '<span>Close</span></button></div>'));
    var body = document.createElement('div');
    body.className = 'sx-pop-body';
    if (typeof content === 'string') body.innerHTML = content; else body.appendChild(content);
    p.appendChild(body);
    var isMenu = !opts.title && (/\bsx-pop-menu\b/.test(opts.cls || '') || !!body.querySelector('.sx-menu, .sx-align-grid'));
    p.setAttribute('role', isMenu ? 'menu' : 'dialog');
    if (isMenu) {
      p.removeAttribute('aria-label');
      p.querySelectorAll('button, a[href]').forEach(function (n) { n.setAttribute('role', 'menuitem'); });
    } else p.setAttribute('aria-label', opts.title || opts.label || 'Options');
    p._menu = isMenu;
    p.hidden = false;
    popAnchor = anchor || null;
    if (popAnchor && popAnchor.setAttribute) popAnchor.setAttribute('aria-expanded', 'true');
    var x = p.querySelector('.sx-pop-x');
    if (x) x.onclick = function () { closePop(); };
    placePop();
    bindPopSheet(p);
    p.scrollTop = 0;   /* one box for every popover: it starts at its top, wherever the last one was left */
    requestAnimationFrame(function () { p.classList.add('is-on'); });
    if (opts.focus !== false) {
      var first = focusables(p).filter(function (n) { return isMenu || !/INPUT|TEXTAREA|SELECT/.test(n.tagName) || !coarse(); })[0];
      if (first) try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
    }
    return body;
  }
  function placePop() {
    var p = E.pop;
    if (p.hidden) return;
    if (isPhone() || !popAnchor) { p.classList.add('is-sheet'); p.style.left = p.style.top = ''; if (isPhone()) popReveal(p); return; }
    p.classList.remove('is-sheet');
    var r = popAnchor.getBoundingClientRect();
    var pw = p.offsetWidth, ph = p.offsetHeight;
    var x = clamp(r.left + r.width / 2 - pw / 2, 8, innerWidth - pw - 8);
    var y = r.bottom + 8;
    if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 8);
    y = Math.max(8, Math.min(y, innerHeight - ph - 8));   /* fits neither above nor below (a phone on its side): on the screen, over the control */
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    /* it grows from the control that opened it */
    p.style.setProperty('--pop-ox', Math.round(clamp(r.left + r.width / 2 - x, 0, pw)) + 'px');
    p.style.setProperty('--pop-oy', y < r.top ? '100%' : '0%');
  }
  /* The control that opened the pop, or its re-rendered twin (same data-cmd) if the toolbar was drawn again. */
  function liveAnchor(a) {
    if (!a) return null;
    if (a.isConnected && a.offsetParent !== null) return a;
    var c = a.getAttribute && a.getAttribute('data-cmd');
    var twin = c ? root.querySelector('[data-cmd="' + c + '"]:not([hidden])') : null;
    if (twin && twin.offsetParent !== null) return twin;
    return E.tool.querySelector('[data-cmd="more"]:not([hidden]), [data-cmd="tbMore"]:not([hidden])');
  }
  /* Phone: the colour sheet covered the very thing being coloured. While it is open the page slides up (same size) so the
     selection shows above it, and slides back when it closes. */
  function popReveal(p) {
    if (S.popShift || !p.classList.contains('is-color') || !S.project || S.editing || !scene.selection || !scene.selection().length) return;
    var top = Infinity, bottom = -Infinity;
    scene.selection().forEach(function (id) { var r = scene.screenRect && scene.screenRect(id); if (r && r.height) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); } });
    if (top === Infinity) return;
    var limit = innerHeight - p.offsetHeight - 28, head = E.head.getBoundingClientRect().bottom + 8;
    if (bottom <= limit) return;
    var dy = Math.max(limit - bottom, head - top);
    if (dy >= 0) return;
    var v = scene.view();
    S.popShift = { zoom: v.zoom, panX: v.panX, panY: v.panY, to: v.panY + dy };
    animView(v.zoom, v.panX, v.panY + dy, 240);
  }
  function popUnreveal() {
    var b = S.popShift;
    S.popShift = null;
    if (!b) return;
    var v = scene.view();
    /* only if the person did not zoom or pan meanwhile */
    if (Math.abs(v.zoom - b.zoom) < 1e-6 && Math.abs(v.panY - b.to) < 1) animView(b.zoom, b.panX, b.panY, 240);
  }
  function closePop(o) {
    o = o || {};
    if (E.pop.hidden) return;
    popUnreveal();
    var had = E.pop.contains(document.activeElement);
    var a = popAnchor;
    E.pop.classList.remove('is-on');
    E.pop.hidden = true;
    E.pop.innerHTML = '';
    popAnchor = null;
    if (a && a.setAttribute) a.setAttribute('aria-expanded', 'false');
    if (had && !o.keepFocus) {
      var back = liveAnchor(a);
      if (back) try { back.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  E.pop.addEventListener('keydown', function (e) {
    var k = e.key;
    var list = focusables(E.pop);
    if (!list.length) return;
    var act = document.activeElement;
    var i = list.indexOf(act);
    var field = /INPUT|TEXTAREA|SELECT/.test((act && act.tagName) || '');
    if (k === 'Tab') {
      if (E.pop._menu) { closePop(); return; }
      e.preventDefault();
      var n = list.length;
      list[((i < 0 ? 0 : i) + (e.shiftKey ? -1 : 1) + n) % n].focus();
      return;
    }
    if (field) return;
    /* type-ahead: a letter moves to the next item that starts with it */
    if (E.pop._menu && k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var lc = k.toLowerCase();
      for (var s = 1; s <= list.length; s++) {
        var cand = list[((i < 0 ? -1 : i) + s + list.length) % list.length];
        var lab = cand.textContent.trim().toLowerCase();
        if (lab.charAt(0) === lc) { e.preventDefault(); cand.focus(); return; }
      }
    }
    var next = -1;
    if (k === 'ArrowDown' || k === 'ArrowRight') next = i < 0 ? 0 : (i + 1) % list.length;
    else if (k === 'ArrowUp' || k === 'ArrowLeft') next = i < 0 ? list.length - 1 : (i - 1 + list.length) % list.length;
    else if (k === 'Home') next = 0;
    else if (k === 'End') next = list.length - 1;
    if (next < 0) return;
    e.preventDefault();
    list[next].focus();
  });

  /* Dialogs: plain-text names, Tab stays inside, focus returns to where it was. */
  function openModal(title, content, opts) {
    opts = opts || {};
    var m = E.modal;
    if (m.hidden) S.modalReturn = document.activeElement;
    var plain = String(title).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    m.classList.toggle('is-big', !!opts.big);
    m.innerHTML = '<div class="sx-modal-card' + (opts.wide ? ' is-wide' : '') + (opts.big ? ' is-big' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(plain) + '"><div class="sx-modal-head"><h2>' + title + '</h2><button type="button" class="sx-iconbtn has-label" data-close aria-label="Close" title="Close">' + ic('x') + '<span>Close</span></button></div><div class="sx-modal-body"></div></div>';
    var body = m.querySelector('.sx-modal-body');
    if (typeof content === 'string') body.innerHTML = content; else body.appendChild(content);
    m.hidden = false;
    requestAnimationFrame(function () { m.classList.add('is-on'); });
    m.querySelector('[data-close]').onclick = closeModal;
    m.onclick = function (e) { if (e.target === m) closeModal(); };
    /* a phone shows a dialog as a sheet from the bottom edge (studio.css): it moves like the other sheets, by its header */
    if (!opts.big) {
      var card = m.querySelector('.sx-modal-card');
      driveSheet(card, {
        handle: function (t) { return !!(t.closest && t.closest('.sx-modal-head')); },
        on: function () { return isPhone() && !card.classList.contains('is-big'); },
        close: function () { if (card.isConnected) closeModal(); }
      });
    }
    var f = m.querySelector('.sx-modal-body button, .sx-modal-body input') || m.querySelector('button, input');
    /* never by a scroll: on a phone on its side the first field is far down, and the box opened in the middle of itself */
    if (f) setTimeout(function () { if (!m.hidden && !m.contains(document.activeElement)) f.focus({ preventScroll: true }); }, 30);
    return body;
  }
  /* An iPhone's keyboard covers the foot of the screen and changes nothing but visualViewport: the box that rises from the
     bottom edge (Rename, the colours) lay under it, its field with it. While the keyboard is up, dialogs and popover sheets
     end where it starts (studio.css html.sx-kb), and the field typed in is scrolled into what is left. */
  (function () {
    var vv = window.visualViewport, de = document.documentElement, t = 0;
    if (!vv || !vv.addEventListener) return;
    function reveal() {
      var f = document.activeElement;
      if (!f || !f.closest || !f.closest('.sx-modal, .sx-pop, .pk-pop') || !/INPUT|TEXTAREA|SELECT/.test(f.tagName)) return;
      var pp = f.closest('.pk-pop');   /* a small popover beside its control (Width): it moves up above the keyboard */
      if (pp) { var q0 = f.getBoundingClientRect(), lo = vv.offsetTop + vv.height - 12; if (q0.bottom > lo) { pp.style.transform = 'translateY(' + Math.round(lo - q0.bottom) + 'px)'; pp.setAttribute('data-kb-moved', ''); } return; }
      for (var n = f.parentElement; n && n !== document.body; n = n.parentElement) {
        if (n.scrollHeight <= n.clientHeight + 4 || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
        var r = f.getBoundingClientRect(), b = n.getBoundingClientRect(), low = Math.min(b.bottom, vv.offsetTop + vv.height) - 12;
        if (r.bottom > low) n.scrollTop += r.bottom - low;
        return;
      }
    }
    function fitKb() {
      var h0 = de.clientHeight || innerHeight, on = coarse() && (vv.scale || 1) < 1.05 && h0 - vv.height > 120;
      de.classList.toggle('sx-kb', on);
      if (!on) { [].forEach.call(document.querySelectorAll('[data-kb-moved]'), function (n) { n.style.transform = ''; n.removeAttribute('data-kb-moved'); }); return; }
      de.style.setProperty('--vv-top', Math.round(vv.offsetTop) + 'px');
      de.style.setProperty('--vv-h', Math.round(vv.height) + 'px');
      de.style.setProperty('--vv-b', Math.max(0, Math.round(h0 - vv.offsetTop - vv.height)) + 'px');
      clearTimeout(t); t = setTimeout(reveal, 60);
    }
    vv.addEventListener('resize', fitKb);
    vv.addEventListener('scroll', fitKb);
  })();
  /* Big dialogs (opts.big: many fields, a preview beside the form): at least 80% of the screen (1280 px at most), a full-screen sheet on a phone,
     the head and this footer stay put and only the body scrolls. modalFoot() gives the footer (made on first call) for the one primary action. */
  function modalFoot() {
    var card = E.modal.querySelector('.sx-modal-card');
    if (!card) return null;
    var f = card.querySelector('.sx-modal-foot');
    if (!f) { f = document.createElement('div'); f.className = 'sx-modal-foot'; card.appendChild(f); }
    return f;
  }
  /* While a dialog is open, Tab pressed with the focus still outside it (the dialog takes focus a moment after it opens) goes into the dialog, never around the page behind it. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || E.modal.hidden || E.modal.contains(document.activeElement)) return;
    var list = focusables(E.modal);
    e.preventDefault();
    if (list.length) list[e.shiftKey ? list.length - 1 : 0].focus();
  }, true);
  E.modal.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || E.modal.hidden) return;
    var list = focusables(E.modal);
    if (!list.length) { e.preventDefault(); return; }
    var i = list.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
    else if (!e.shiftKey && (i < 0 || i === list.length - 1)) { e.preventDefault(); list[0].focus(); }
  });
  function closeModal() {
    var was = !E.modal.hidden;
    E.modal.classList.remove('is-on', 'is-big'); E.modal.hidden = true; E.modal.innerHTML = '';
    if (S.onModalClose) { var f = S.onModalClose; S.onModalClose = null; f(); }
    var back = S.modalReturn;
    S.modalReturn = null;
    if (was && E.modal.hidden && back && back.isConnected && back !== document.body) try { back.focus({ preventScroll: true }); } catch (e) {}
  }
  /* ---------- UI builders shared with panels ---------- */
  var ui = {
    section: function (title, extra) {
      return h('<div class="sx-sec"><div class="sx-sec-head"><h3>' + esc(title) + '</h3>' + (extra || '') + '</div><div class="sx-sec-body"></div></div>');
    },
    slider: function (o) {
      var mul = o.mul || 1;
      var v = o.value == null ? 0 : o.value;
      var shown = Math.round(v / mul * 100) / 100;
      var node = h('<div class="sx-slider"><div class="sx-slider-row"><label title="' + say('Double-click to reset', 'Double-tap to reset') + '">' + esc(o.label) + '</label><output class="sx-val" tabindex="0" role="button" aria-label="' + esc(o.label) + ' value, ' + say('click', 'tap') + ' to type">' + esc(o.fmt ? o.fmt(shown) : shown) + '</output></div><div class="sx-range"><input type="range" min="' + o.min + '" max="' + o.max + '" step="' + (o.step || 1) + '" value="' + shown + '" aria-label="' + esc(o.label) + '"></div></div>');
      var input = node.querySelector('input');
      var out = node.querySelector('output');
      var dflt = o.reset == null ? (o.min <= 0 && o.max >= 0 ? 0 : null) : o.reset;
      if (dflt != null && dflt > o.min && dflt < o.max) {
        var tick = document.createElement('i');
        tick.className = 'sx-tick';
        tick.style.setProperty('--d', String((dflt - o.min) / (o.max - o.min)));
        node.querySelector('.sx-range').appendChild(tick);
      }
      function editVal() {
        if (node.querySelector('.sx-val-in')) return;
        var ed = document.createElement('input');
        ed.className = 'sx-val-in';
        ed.type = 'number';
        ed.min = o.min; ed.max = o.max; ed.step = o.step || 1;
        ed.value = input.value;
        ed.setAttribute('aria-label', o.label);
        out.hidden = true;
        out.parentNode.appendChild(ed);
        ed.focus();
        ed.select();
        var done = false;
        function finish(apply) {
          if (done) return;
          done = true;
          var n = Number(ed.value);
          ed.remove();
          out.hidden = false;
          if (!apply || !isFinite(n)) return;
          key = gesture();
          input.value = clamp(n, o.min, o.max);
          input.dispatchEvent(new Event('input'));
          input.dispatchEvent(new Event('change'));
          out.focus();
        }
        ed.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } });
        ed.addEventListener('blur', function () { finish(true); });
      }
      out.addEventListener('click', editVal);
      out.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editVal(); } });
      var pending = null, raf = 0, key = null;
      function paintFill() {
        var t = (Number(input.value) - o.min) / ((o.max - o.min) || 1);
        if (LE.rangeFill) LE.rangeFill(input); else input.style.setProperty('--t', (t * 100) + '%');   /* app.js: the fill ends under the knob */
        if (o.min < 0) {
          var z = (0 - o.min) / (o.max - o.min);
          input.style.setProperty('--z', LE.rangeFill ? LE.rangeFill.at(z) : (z * 100) + '%');
          node.classList.add('is-bi');
        }
      }
      function flush() {
        raf = 0;
        if (pending == null) return;
        var val = pending;
        pending = null;
        o.onInput(r6(val * mul), key || (key = gesture()));
      }
      input.addEventListener('pointerdown', function () { key = gesture(); });
      input.addEventListener('input', function () {
        var n = Number(input.value);
        out.textContent = o.fmt ? o.fmt(n) : n;
        paintFill();
        pending = n;
        if (!raf) raf = requestAnimationFrame(flush);
      });
      input.addEventListener('change', function () {
        if (raf) { cancelAnimationFrame(raf); flush(); }
        key = null;
        if (o.onEnd) o.onEnd();
      });
      function resetVal() {
        var d = o.reset == null ? 0 : o.reset;
        key = gesture();
        input.value = d;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
      }
      node.querySelector('label').addEventListener('dblclick', resetVal);
      input.addEventListener('dblclick', resetVal);
      node.set = function (val) { var s = Math.round(val / mul * 100) / 100; input.value = s; out.textContent = o.fmt ? o.fmt(s) : s; paintFill(); };
      paintFill();
      return node;
    },
    seg: function (options, value, onPick, cls) {
      var node = h('<div class="sx-seg' + (cls ? ' ' + cls : '') + '" role="group"><i class="sx-seg-thumb" aria-hidden="true"></i></div>');
      var thumb = node.firstChild;
      function place(animate) {
        var on = node.querySelector('button[aria-pressed="true"]');
        if (!on || !on.offsetWidth) { node.classList.remove('has-thumb'); return; }
        if (!animate) thumb.style.transition = 'none';
        thumb.style.width = on.offsetWidth + 'px';
        thumb.style.transform = 'translateX(' + on.offsetLeft + 'px)';
        thumb.style.height = on.offsetHeight + 'px';
        thumb.style.top = on.offsetTop + 'px';
        node.classList.add('has-thumb');
        if (!animate) { void thumb.offsetWidth; thumb.style.transition = ''; }
      }
      options.forEach(function (op) {
        var b = h('<button type="button" aria-pressed="' + (op[0] === value) + '">' + (op[2] ? ic(op[2]) : '') + '<span>' + esc(op[1]) + '</span></button>');
        b.onclick = function () {
          node.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          place(true);
          onPick(op[0]);
        };
        node.appendChild(b);
      });
      if (window.ResizeObserver) new ResizeObserver(function () { place(false); }).observe(node);
      else requestAnimationFrame(function () { place(false); });
      return node;
    },
    toggle: function (label, checked, onChange, hint) {
      var node = h('<label class="sx-toggle"><span><b>' + esc(label) + '</b>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span><input type="checkbox"' + (checked ? ' checked' : '') + '><i aria-hidden="true"></i></label>');
      node.querySelector('input').onchange = function (e) { onChange(e.target.checked); };
      return node;
    },
    /* value may be a function: the swatch then follows it after every change, undo and redo (syncSwatches). */
    swatchBtn: function (value, label, onClick) {
      var b = h('<button type="button" class="sx-swatch-btn" aria-label="' + esc(label) + '"><i></i><span>' + esc(label) + '</span></button>');
      if (typeof value === 'function') { b._live = value; b.setAttribute('data-live', ''); try { value = value(); } catch (e) { value = null; } }
      paintSwatch(b.querySelector('i'), value);
      b.onclick = function () { onClick(b); };
      return b;
    },
    empty: function (title, text, actions) {
      var n = h('<div class="sx-empty"><div class="sx-empty-art">' + ic('image') + '</div><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p><div class="sx-empty-act"></div></div>');
      (actions || []).forEach(function (a) {
        var b = h('<button type="button" class="btn ' + (a.gold ? 'btn-gold' : '') + ' btn-sm">' + esc(a.label) + '</button>');
        b.onclick = a.fn;
        n.querySelector('.sx-empty-act').appendChild(b);
      });
      return n;
    },
    lazy: function (container, onShow) {
      if (!('IntersectionObserver' in window)) { container.querySelectorAll('[data-lazy]').forEach(onShow); return null; }
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          onShow(en.target);
        });
      }, { root: E.panelBody, rootMargin: '200px 0px' });
      container.querySelectorAll('[data-lazy]').forEach(function (n) { io.observe(n); });
      LAZY.push({ io: io, c: container, at: Date.now() });
      return io;
    }
  };
  /* Observers made by ui.lazy hang off the panel body, which never goes away: one whose tiles never scrolled into view
     kept its whole old panel in memory (the tiles, and whatever its callback can reach). They are disconnected once their
     container has left the page (speed plan E5). A kept panel is still in the page, so its observers keep working. */
  var LAZY = [];
  function lazySweep() {
    if (!LAZY.length) return;
    var now = Date.now();
    LAZY = LAZY.filter(function (z) {
      if (z.c.isConnected || now - z.at < 3000) return true;   /* (a container just made may not be in the page yet) */
      try { z.io.disconnect(); } catch (e) {}
      return false;
    });
  }
  /* A sticky footer for a panel's primary action: stays at the bottom of the side panel or phone sheet while the rest scrolls. */
  ui.actions = function (nodes) {
    var bar = h('<div class="sx-sheet-actions"></div>');
    [].concat(nodes || []).forEach(function (n) { if (n) bar.appendChild(typeof n === 'string' ? h(n) : n); });
    return bar;
  };

  function cssFill(v) {
    if (!v) return 'transparent';
    if (typeof v === 'string') return v;
    if (v.type === 'none') return 'transparent';
    /* A pattern: its ground with a dot of its motif colour; a rich gradient: its colours. */
    if (v.type === 'pattern' && v.pattern) return 'radial-gradient(circle at 50% 50%, ' + (v.color || '#17131F') + ' 0 28%, rgba(0,0,0,0) 31%) ' + (v.pattern.bg || '#ffffff');
    if (v.type === 'rich' && v.gradient && v.gradient.colors && v.gradient.colors.length > 1) return 'linear-gradient(135deg,' + v.gradient.colors.slice(0, 5).join(',') + ')';
    var cols = v.colors && v.colors.length ? v.colors : [v.color || '#7457F0'];
    if (v.type === 'linear' || v.kind === 'linear' || (v.type === 'gradient' && v.kind !== 'radial')) return 'linear-gradient(' + ((v.angle || 0) + 90) + 'deg,' + (cols.length > 1 ? cols.join(',') : cols[0] + ',' + cols[0]) + ')';
    if (v.type === 'radial' || v.kind === 'radial') return 'radial-gradient(circle,' + (cols.length > 1 ? cols.join(',') : cols[0] + ',' + cols[0]) + ')';
    return v.color || cols[0];
  }
  function paintSwatch(node, v) {
    node.style.background = cssFill(v);
    node.classList.toggle('is-clear', !v || v === 'transparent' || (v && v.type === 'none'));
  }
  /* Live swatches (a swatchBtn given a getter) in the panel and the open popover show the value as it is now. */
  function syncSwatches() {
    [E.panelBody, E.pop].forEach(function (host) {
      if (!host || !host.querySelectorAll) return;
      [].forEach.call(host.querySelectorAll('[data-live]'), function (b) {
        if (typeof b._live !== 'function') return;
        var v; try { v = b._live(); } catch (e) { return; }
        var i = b.querySelector('i') || b;
        if (b._liveKey === JSON.stringify(v == null ? null : v)) return;
        b._liveKey = JSON.stringify(v == null ? null : v);
        if (typeof b._paint === 'function') b._paint(v); else paintSwatch(i, v);
      });
    });
  }

  /* ---------- Colors ---------- */
  function docColors() {
    var seen = {}, out = [];
    function add(c) { if (typeof c === 'string' && /^#|^rgb|^hsl/i.test(c) && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); } }
    var d = doc();
    if (d.background) { add(d.background.color); (d.background.colors || []).forEach(add); }
    d.layers.forEach(function (l) {
      add(l.color);
      if (l.fill) { add(l.fill.color); (l.fill.colors || []).forEach(add); }
      if (l.stroke) add(l.stroke.color);
      if (l.background) add(l.background.color);
    });
    ((studio().docColors) || []).forEach(add);
    return out.slice(0, 18);
  }
  function addRecent(c) {
    if (typeof c !== 'string') return;
    S.recentColors = [c].concat(S.recentColors.filter(function (x) { return x.toLowerCase() !== c.toLowerCase(); })).slice(0, 12);
    lsSet('le-studio-colors', S.recentColors);
  }
  function toHex(c) {
    if (typeof c !== 'string') return '#7457f0';
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(function (x) { return x + x; }).join('');
    var cv = document.createElement('canvas').getContext('2d');
    cv.fillStyle = '#000';
    cv.fillStyle = c;
    var v = cv.fillStyle;
    return /^#/.test(v) ? v : '#7457f0';
  }
  function colorPop(anchor, o) {
    if (PANELS._colorPop) return PANELS._colorPop(ctx, anchor, o);
    return colorPopBasic(anchor, o);
  }
  function colorPopBasic(anchor, o) {
    var body = h('<div class="sx-colors"></div>');
    var key = gesture();
    function pick(v, end) {
      o.onChange(v, key);
      if (end) { if (typeof v === 'string') addRecent(v); key = gesture(); }
    }
    function row(title, list, isGrad) {
      if (!list.length) return;
      var sec = h('<div class="sx-colors-sec"><span>' + esc(title) + '</span><div class="sx-colors-grid"></div></div>');
      list.forEach(function (c) {
        var val = isGrad ? { type: 'linear', colors: c, angle: 45 } : c;
        var b = h('<button type="button" class="sx-chip-color" aria-label="' + esc(isGrad ? 'Gradient ' + c.join(' to ') : c) + '"></button>');
        paintSwatch(b, val);
        b.onclick = function () { pick(val, true); };
        sec.lastChild.appendChild(b);
      });
      body.appendChild(sec);
    }
    var cur = typeof o.value === 'string' ? o.value : (o.value && (o.value.color || (o.value.colors && o.value.colors[0]))) || '#7457F0';
    var custom = h('<div class="sx-colors-custom"><label class="sx-colorwell"><input type="color" value="' + toHex(cur) + '" aria-label="Custom color"><i></i></label><input class="sx-input sx-hex" value="' + esc(toHex(cur)) + '" aria-label="Hex color" maxlength="9" spellcheck="false">' + (window.EyeDropper ? '<button type="button" class="sx-iconbtn" data-eye aria-label="Pick a color from the screen">' + ic('pipette') + '</button>' : '') + (o.none ? '<button type="button" class="sx-iconbtn" data-none aria-label="No color">' + ic('x') + '</button>' : '') + '</div>');
    var well = custom.querySelector('input[type=color]');
    var hexIn = custom.querySelector('.sx-hex');
    custom.querySelector('i').style.background = toHex(cur);
    var raf = 0, pend = null;
    well.addEventListener('input', function () {
      pend = well.value;
      hexIn.value = well.value;
      custom.querySelector('i').style.background = well.value;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; pick(pend, false); });
    });
    well.addEventListener('change', function () { pick(well.value, true); });
    hexIn.addEventListener('change', function () {
      var v = hexIn.value.trim();
      if (!/^#/.test(v)) v = '#' + v;
      if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) pick(v, true);
    });
    var eye = custom.querySelector('[data-eye]');
    if (eye) eye.onclick = function () {
      var go = function () { return new window.EyeDropper().open().then(function (r) { pick(r.sRGBHex, true); if (LE.support) LE.support.reportSuccess('studio.eyedropper'); }); };
      (LE.support && LE.support.gate ? LE.support.gate('studio.eyedropper', { title: 'Pick a colour from the screen', run: go }) : go()).catch(function () {});
    };
    var none = custom.querySelector('[data-none]');
    if (none) none.onclick = function () { pick(o.none === 'null' ? null : { type: 'none' }, true); };
    body.appendChild(custom);
    if (o.gradient && o.value && typeof o.value === 'object' && (o.value.type === 'linear' || o.value.type === 'radial')) {
      var g = o.value;
      var gs = h('<div class="sx-colors-sec"><span>Gradient</span></div>');
      gs.appendChild(ui.seg([['linear', 'Linear'], ['radial', 'Radial']], g.type, function (t) { g = Object.assign({}, g, { type: t }); pick(g, true); }));
      gs.appendChild(ui.slider({ label: 'Angle', min: 0, max: 360, value: g.angle || 0, onInput: function (v, k) { g = Object.assign({}, g, { angle: v }); o.onChange(g, k); } }));
      body.appendChild(gs);
    }
    row('Document colors', docColors());
    row('Recent', S.recentColors);
    row('JustEdit palette', PALETTE);
    if (o.gradient) row('Gradients', GRADIENTS, true);
    return openPop(anchor, body, { title: o.title || 'Color', cls: 'sx-pop-colors' });
  }

  /* ---------- Shell ---------- */
  /* Header (spec §5.3), left to right: the logo (a link to the JustEdit home, goHome saves first) and "…" = the app menu (File, Edit, View, Help) · the design title with its menu and
     the one save status (it opens the privacy proof; it replaces the "Private by design" pill) · Undo, Redo · Simple | Expert
     (1280 px and wider; the View menu below that) · Share (grey) · Download, the one filled button. History, Performance,
     Theme, Shortcuts and Start left the header: they are in the app menu. On a phone: menu · title · Undo · Download (icon). */
  var MARK = '<svg aria-hidden="true" focusable="false" viewBox="0 0 512 512"><defs><linearGradient id="lest-sb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1D2040"/><stop offset="1" stop-color="#121427"/></linearGradient><linearGradient id="lest-sc" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#FFF8EC"/><stop offset="1" stop-color="#EFE0C9"/></linearGradient><linearGradient id="lest-sd" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#C21E58"/><stop offset="1" stop-color="#FF9A5E"/></linearGradient></defs><g class="je-ink"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#lest-sb)"/></g><g class="je-cream" display="none"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#lest-sc)"/></g><g class="je-glyph"><path class="je-j" d="M152.5 473 154.7 464.1Q172.5 464.1 187.5 451.5Q202.6 438.9 210.1 408.3L269.1 197.3Q271.8 187.1 270.9 182.9Q270 178.6 264.7 178.6Q258 178.6 252.3 185.1Q246.5 191.5 240.7 206.6L230.5 233.6H222.1L234.5 199Q243.8 173.3 262.7 163.4Q281.5 153.4 301.5 153.4Q324.1 153.4 334 162.9Q344 172.4 344.9 186.9Q345.8 201.3 341.8 215.4L303.7 354.2Q297.5 380.4 289.9 398.1Q282.4 415.8 272.4 428.2Q262.5 440.6 248.3 450.8Q234.5 460.6 211.9 466.8Q189.3 473 152.5 473Z" fill="#fff"/><path d="M285.9 90Q285.9 66.1 301.5 54.5Q317 43 340 43Q359.5 43 369.5 50.5Q379.5 58.1 379.5 73.1Q379.5 94 363.7 106.6Q348 119.2 325 119.2Q305.9 119.2 295.9 111.7Q285.9 104.2 285.9 90Z" fill="url(#lest-sd)"/></g></svg>';
  function saveText(state) {
    if (!S.project) return 'On this device';
    return state === 'dirty' ? 'Saving…' : state === 'error' ? 'Not saved: storage full' : state === 'preview' ? 'Previewing' : 'Saved on this device';
  }
  /* The home before anything is made shows no phantom design name (only while the start screen shows: a design being
     restored keeps its header as it is, so nothing in it moves when the design arrives). */
  function markNoDesign() { root.classList.toggle('sx-no-design', !S.project && root.classList.contains('is-start')); }
  function renderHead() {
    var name = S.project ? S.project.name : 'Untitled design';
    markNoDesign();
    var st = S.dirty ? 'dirty' : 'saved';
    E.head.innerHTML =
      '<span class="sx-logo"><a class="sx-logo-home" href="../" data-home aria-label="JustEdit home" title="JustEdit home"><span class="sx-mark">' + MARK + '</span></a>' +
      '<button type="button" class="sx-logo-btn sx-file-btn has-label" data-cmd="fileMenu" aria-haspopup="dialog" aria-expanded="false" aria-label="Menu: file, save, edit, view and help" title="Menu" data-le-help="shell.menu" data-le-help-at="none">' + ic('more', 'sx-logo-more') + '<span class="sx-lbl">Menu</span></button></span>' +
      '<div class="sx-title">' +
        '<span class="sx-home-t le-wordmark" aria-hidden="true">justedit<span></span></span>' +
        '<label class="sx-name"><span class="sr">Design name</span><input id="sx-name" value="' + esc(name) + '" maxlength="120" spellcheck="false" aria-label="Design name"></label>' +
        '<button type="button" class="sx-iconbtn sx-title-btn sx-head-act" data-cmd="titleMenu" aria-haspopup="menu" aria-expanded="false" aria-label="Design options: rename, resize, duplicate" title="Design options" data-le-help="shell.title" data-le-help-at="none">' + ic('chev') + '</button>' +
        '<button type="button" class="sx-save" id="sx-save" data-cmd="trustPanel" data-state="' + st + '" aria-haspopup="dialog" title="Nothing leaves this device. See what this page has sent." data-le-help="shell.status" data-le-help-at="none"><i aria-hidden="true"></i><span>' + saveText(st) + '</span></button>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost sx-designs-btn sx-head-act" data-cmd="yourDesigns" aria-label="Your designs" title="Your designs: every design saved on this device">' + ic('projects') + '<span class="sx-l-long">Your designs</span><span class="sx-l-short" data-l="Designs" aria-hidden="true"></span></button>' +
      '<span class="sx-grow"></span>' +
      /* The quick search (app.js opens le-studio-search.js on any [data-search]); "/" and Ctrl+K open it too. */
      '<button type="button" class="sx-iconbtn sx-head-search le-qs-btn has-label" data-search aria-label="Search the studio (/)" title="Search tools, templates, photos and help (/ or Ctrl+K)">' + ic('search') + '<span>Search</span><kbd aria-hidden="true">/</kbd></button>' +
      '<button type="button" class="sx-iconbtn sx-head-act has-label" data-cmd="undo" aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)"' + (S.canUndo ? '' : ' disabled') + '>' + ic('undo') + '<span>Undo</span></button>' +
      '<button type="button" class="sx-iconbtn sx-head-act sx-redo has-label" data-cmd="redo" aria-label="Redo (Ctrl+Shift+Z)" title="Redo (Ctrl+Shift+Z)"' + (S.canRedo ? '' : ' disabled') + '>' + ic('redo') + '<span>Redo</span></button>' +
      modeSeg() +
      '<button type="button" class="btn sx-share sx-head-act" data-cmd="share" aria-label="Share" title="Share" data-le-help="shell.share" data-le-help-at="none">' + ic('share') + '<span>Share</span></button>' +
      '<button type="button" class="btn btn-gold sx-download sx-head-act" data-cmd="export" aria-label="Download" title="Download (Ctrl+E)">' + ic('download') + '<span>Download</span></button>';
    var input = byId('sx-name');
    input.addEventListener('change', function () {
      if (!S.project) return;
      S.project.name = input.value.trim() || 'Untitled design';
      markDirty();
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === 'Escape') input.blur(); });
    paintSave(st);
  }
  function paintSave(state) {
    var n = byId('sx-save');
    if (!n) return;
    if (n._st === state) return;   /* the same state again (every change of a drag says "dirty"): nothing to write */
    n._st = state;
    n.setAttribute('data-state', state);
    n.lastChild.textContent = saveText(state);
    n.setAttribute('aria-label', saveText(state) + '. Private by design: see what this page has sent');
  }
  function setSave(state) { paintSave(state); }

  /* ---------- Tools: rail (desktop), tab bar + More sheet (phone) ----------
     The list is RAIL, then anything another module registers: PANELS._rail.push({ id, label, icon, order }) or a panel spec with
     `rail: { label, icon }`. The phone tab bar shows PRIMARY plus "More", a grid sheet with every other tool. */
  var PRIMARY = ['templates', 'elements', 'text', 'photos'];   /* phone tabs (spec §10): these four + More */
  var SNAPS = ['peek', 'half', 'full'];
  /* Adjust, Filters and Looks are pages of Edit photo (le-studio-photo.js), which opens at half: their old ids must not
     say peek here. Before that file had arrived, the first tap on Filters opened a 96 px strip of half a row of cards. */
  var SHEET_PREF = { fonts: 'full', projects: 'full', export: 'full', history: 'full', draw: 'peek' };
  function iconHtml(name) {
    if (I[name]) return ic(name);
    if (/^\s*</.test(name || '')) return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + name + '</svg>';
    return ic('apps');
  }
  function railItems() {
    var list = RAIL.map(function (r, i) { return { id: r[0], label: r[1], icon: r[2], group: r[3], order: r[3] === 'pin' ? 100000 : i * 10 }; });
    var seen = {};
    list.forEach(function (x) { seen[x.id] = 1; });
    /* panels the new rail folded into another item are not added back by their own `rail` registration */
    Object.keys({ design: 1, uploads: 1, adjust: 1, filters: 1, recipes: 1, projects: 1, fields: 1 }).forEach(function (k) { seen[k] = 1; });
    function add(it) {
      if (!it || !it.id || seen[it.id] || !PANELS[it.id]) return;
      seen[it.id] = 1;
      list.push({ id: it.id, label: it.label || it.id, icon: it.icon || 'apps', group: 'more', order: typeof it.order === 'number' ? it.order : 1000 + list.length });
    }
    (PANELS._rail || []).forEach(function (r) { add(Array.isArray(r) ? { id: r[0], label: r[1], icon: r[2], order: r[3] } : r); });
    Object.keys(PANELS).forEach(function (id) {
      var sp = PANELS[id];
      if (id.charAt(0) === '_' || !sp || !sp.rail) return;
      var o = typeof sp.rail === 'object' ? sp.rail : {};
      add({ id: id, label: o.label || (typeof sp.title === 'string' ? sp.title : id), icon: o.icon, order: o.order });
    });
    return list.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return a.order - b.order || a.i - b.i; });
  }
  var RAIL_HELP = { templates: 'rail.templates', photos: 'rail.photos', photo: 'rail.photo' };
  function railBtn(it, cls) {
    var hp = RAIL_HELP[it.id] ? ' data-le-help="' + RAIL_HELP[it.id] + '" data-le-help-at="none"' : '';
    return '<button type="button" class="sx-rail-btn' + (cls ? ' ' + cls : '') + '" data-panel-btn="' + esc(it.id) + '" aria-label="' + esc(it.label) + '" title="' + esc(it.label) + '" aria-pressed="' + (S.panel === it.id) + '"' + hp + '><span class="sx-rail-ic">' + iconHtml(it.icon) + '</span><span class="sx-rail-lb">' + esc(it.label) + '</span></button>';
  }
  function renderRail() {
    var items = railItems();
    /* groups are separated by a hairline; the pinned item (Layers) sits at the foot, after the overflow "More" */
    var html = '', last = null, pinned = '';
    items.forEach(function (it) {
      if (it.group === 'pin') { pinned += railBtn(it, 'sx-rail-pin'); return; }
      if (last && it.group !== last) html += '<span class="sx-rail-sep" aria-hidden="true"></span>';
      html += railBtn(it);
      last = it.group;
    });
    var railHtml = html +
      '<button type="button" class="sx-rail-btn sx-rail-more" data-cmd="railMore" aria-label="More tools" title="More tools" aria-haspopup="menu" aria-expanded="false" hidden><span class="sx-rail-ic">' + ic('more') + '</span><span class="sx-rail-lb">More</span></button>' + pinned;
    var tabsHtml = PRIMARY.map(function (id) { return items.filter(function (it) { return it.id === id; })[0]; }).filter(Boolean).map(function (it) { return railBtn(it); }).join('') +
      railBtn({ id: 'more', label: 'More', icon: 'grid' }, 'sx-tab-more');
    /* same buttons as last time: keep the nodes, so a tap that is half way through (pointerdown, then click) still lands */
    if (E.rail._html !== railHtml || !E.rail.firstChild) { E.rail.innerHTML = railHtml; E.rail._html = railHtml; }
    if (E.tabs._html !== tabsHtml || !E.tabs.firstChild) { E.tabs.innerHTML = tabsHtml; E.tabs._html = tabsHtml; }
    markRail();
    fitRail();
  }
  function markRail() {
    var home = homeOf(S.panel, S.panelOpts);
    var secondary = !!S.panel && PRIMARY.indexOf(home) < 0;
    root.querySelectorAll('[data-panel-btn]').forEach(function (b) {
      var id = b.getAttribute('data-panel-btn');
      var on = !!S.panel && (id === S.panel || id === home) || (id === 'more' && secondary && b.parentNode === E.tabs);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var rm = E.rail.querySelector('.sx-rail-more');
    if (rm) rm.setAttribute('aria-pressed', S.railHidden && S.railHidden.indexOf(home) >= 0 ? 'true' : 'false');
  }
  /* Short laptop screens: smaller rail rhythm first, then icons only, then the rest under "More" (never a hidden scrollbar).
     The pinned Layers stays; the last group goes first. */
  function fitRail() {
    var r = E.rail;
    S.railHidden = [];
    /* Under the start screen the rail is covered: measuring it then cost a forced layout of the whole studio at boot.
       hideStart() fits it once the studio shows. */
    if (root.classList.contains('is-start')) { S.fitDue = true; return; }
    if (!r.offsetParent) return;
    var btns = [].slice.call(r.querySelectorAll('[data-panel-btn]:not(.sx-rail-pin)'));
    var more = r.querySelector('.sx-rail-more');
    r.classList.remove('is-compact', 'is-tight');
    btns.forEach(function (b) { b.hidden = false; });
    if (more) more.hidden = true;
    function over() { return r.scrollHeight > r.clientHeight + 1; }
    if (!over()) return markRail();
    r.classList.add('is-compact');
    if (!over()) return markRail();
    r.classList.add('is-tight');
    if (!over() || !more) return markRail();
    more.hidden = false;
    for (var i = btns.length - 1; i >= 0 && over(); i--) { btns[i].hidden = true; S.railHidden.unshift(btns[i].getAttribute('data-panel-btn')); }
    markRail();
  }
  function railMoreMenu(el) {
    var items = railItems().filter(function (it) { return S.railHidden.indexOf(it.id) >= 0; });
    openPop(el, '<div class="sx-menu">' + items.map(function (it) { return '<button type="button" data-cmd="openPanel:' + esc(it.id) + '">' + iconHtml(it.icon) + esc(it.label) + '</button>'; }).join('') + '</div>', { cls: 'sx-pop-menu' });
  }
  /* The phone "More" sheet (spec §10): every rail item that is not a tab, then Your designs and Download. */
  function moreItems() {
    var out = [];
    railItems().forEach(function (it) { if (PRIMARY.indexOf(it.id) < 0) out.push({ id: it.id, label: it.label, icon: it.icon }); });
    if (PANELS.projects) out.push({ id: 'projects', label: 'Your designs', icon: 'projects' });
    if (PANELS.animate) out.push({ id: 'animate', label: 'Animate', icon: 'animate' });   /* video and GIF (le-studio-animate.js) */
    if (PANELS.export) out.push({ id: 'export', label: 'Download', icon: 'download' });
    return out;
  }
  if (!PANELS.more) {
    PANELS.more = {
      title: 'All tools', eyebrow: 'More', sheet: 'half',
      render: function (c, body) {
        var g = h('<div class="sx-more-grid" role="list"></div>');
        moreItems().forEach(function (it) {
          g.insertAdjacentHTML('beforeend', '<button type="button" class="sx-more-item" role="listitem" ' + (it.cmd ? 'data-cmd="' + esc(it.cmd) + '"' : 'data-panel-btn="' + esc(it.id) + '" aria-pressed="false"') + '><span class="sx-more-ic">' + iconHtml(it.icon) + '</span><span>' + esc(it.label) + '</span></button>');
        });
        body.appendChild(g);
      }
    };
  }

  /* ---------- Panels ---------- */
  function prefSnap(id, opts) {
    var spec = PANELS[id] || {};
    var v = opts && opts.sheet;
    if (!v && opts && opts.full) v = 'full';
    if (!v) { try { v = typeof spec.sheet === 'function' ? spec.sheet(ctx, opts || {}) : spec.sheet; } catch (e) { v = null; } }
    if (!v) v = SHEET_PREF[id];
    if (!(opts && opts.sheet) && !S.project && isPhone()) v = 'full';   /* start screen: a page of its own, not a half sheet over the start screen */
    return SNAPS.indexOf(v) >= 0 ? v : 'half';
  }
  /* New rail ids and app panels resolve to the panel that does the job (see RAIL_HOME, APP_PANELS). */
  function resolvePanel(id, o) {
    o = o || {};
    if (!PANELS[id] && RAIL_HOME[id]) return RAIL_HOME[id](o);
    if (id === 'apps' && o.app && APP_PANELS[o.app] && PANELS[APP_PANELS[o.app]]) {
      var r = Object.assign({ back: 'apps' }, o);
      delete r.app;
      return [APP_PANELS[o.app], r];
    }
    return [id, o];
  }
  /* ---------- The panel state machine (docs/PANELS.md) ----------
     One state says what is open: S.panel (the panel's id or null), S.panelOpts and, on a phone, S.sheet (peek, half or
     full). Two functions change it, openPanel and closePanel, and nothing else may. Each request takes the next
     generation (PM.gen): it is the only request that counts from then on, and whatever an earlier one still had under
     way (a sheet sliding out, a panel that asked for another panel while it drew) is dropped when it comes back.
     Everything on screen is derived from the state, in panelSync (attributes, the frame, the highlights) and openSheet /
     closeSheet (the sheet), so the parts cannot disagree. Leaving a panel never stops the next one: its hooks and its
     close() run guarded. A panel that cannot draw says so in plain words inside itself, with Try again.
     No end of a motion is waited for alone: every motion has a timer beside its event, and after every request a
     watchdog looks at the page once it should be at rest (panelSettle), compares it with the state (panelCheck) and puts
     right what differs (panelRepair). A repair is a bug caught, so it is counted and logged: tests expect none. */
  var PM = { gen: 0, at: 0, pending: false, times: [], repairs: 0, errors: 0, log: [], dog: 0, last: '' };
  function pmNote(kind, what) {
    PM.log.push({ t: Math.round(window.performance ? performance.now() : Date.now()), kind: kind, what: String(what).slice(0, 240) });
    if (PM.log.length > 40) PM.log.shift();
  }
  function guard(what, fn) {
    try { return fn(); } catch (err) { PM.errors++; PM.last = what + ': ' + ((err && err.message) || err); pmNote('error', PM.last); console.error(err); }
  }
  /* A request starts: it gets the next generation, and the clock for "how long until the page is at rest" starts. */
  function pmBegin() {
    PM.gen++;
    PM.at = window.performance ? performance.now() : Date.now();
    PM.pending = true;
    panelSettleSoon(PM_REST);
    return PM.gen;
  }
  /* The page is at rest again after a request (the sheet's driver says so, or the panel frame's own motion ended). */
  function pmRested() {
    if (!PM.pending) return;
    PM.pending = false;
    PM.times.push(Math.round((window.performance ? performance.now() : Date.now()) - PM.at));
    if (PM.times.length > 60) PM.times.shift();
  }
  /* What the state says is put on the page: the frame is there if and only if a panel is open (a closing frame is hidden
     by hidePanelFrame once it has left), the attributes the stylesheet reads, and the highlights. Safe to call at any time. */
  function panelSync() {
    var id = S.panel || '';
    if ((root.getAttribute('data-panel') || '') !== id) root.setAttribute('data-panel', id);
    var home = id ? homeOf(id, S.panelOpts) || '' : '';
    if ((root.getAttribute('data-home') || '') !== home) root.setAttribute('data-home', home);
    root.classList.toggle('has-panel', !!id);
    if (id && E.panel.hidden) E.panel.hidden = false;
    guard('highlights', markRail);
    guard('handles', panelClear);
    backSoon();
  }
  function panelUrl(id) {
    try {
      var url = new URL(location.href);
      if (id) url.searchParams.set('tool', id); else url.searchParams.delete('tool');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);   /* the hash too: a #d= design link is read after the first panel opens */
    } catch (e) {}
  }
  function openPanel(id, opts) {
    var rp = resolvePanel(id, opts);
    id = rp[0]; opts = rp[1];
    var spec = PANELS[id];
    if (!spec) return;
    var ph = PHOTO_TABS.filter(function (x) { return x[2] === id; })[0];
    /* A panel that is another panel on a certain page (Adjust is Edit photo on its Adjust page) says so with
       alias(opts) -> [id, opts]: the state then names the panel that really opens, before anything is drawn. */
    if (typeof spec.alias === 'function') {
      var al = guard('alias ' + id, function () { return spec.alias(opts || {}, ctx); });
      if (al && PANELS[al[0]] && typeof PANELS[al[0]].alias !== 'function') { id = al[0]; opts = al[1] || {}; spec = PANELS[id]; }
    }
    /* Cropping takes every touch on the canvas. A panel asked for meanwhile means the person has moved on: the crop is
       finished first (one undo step), so the canvas answers again. The same on a phone for touching up a cut-out (the brush
       went on painting under Background and Text, and nothing could be selected or moved), the page's background photo
       and a cover to draw. */
    if (scene && scene._crop) guard('crop', function () { scene.setTool('select'); });
    if (typeof MODE !== 'undefined' && MODE && MODE.cur && isPhone() && /^(bgedit|cutout-refine|cutout-tools|redact)$/.test(MODE.cur.id)) guard('mode', function () { modeLeave(MODE.cur.id, 'done'); });
    var gen = pmBegin();
    if (ph) lsSet('le-studio-photo-tab', ph[0]);
    if (S.coachEl) guard('coach', hideCoach);   /* never a coach mark over an open panel */
    guard('popover', closePop);
    var was = S.panel;
    if (was === 'draw' && id !== 'draw') guard('draw', stopDraw);
    /* Download exports what is on the canvas: a text edit in progress is committed first (on a phone the editor would stay open under the sheet). */
    if (id === 'export' && scene && scene._commitEdit) guard('text edit', function () { scene._commitEdit(true); });
    if (was) { guard('keep', keepNote); fire('panel-close', was); }
    if (PM.gen !== gen) return;   /* a hook asked for another panel: that request is the one that counts */
    S.cameBack = !!(was && S.panelOpts && S.panelOpts.back === id);
    /* a new opening (from a tab, a tile, or after Close), not a step inside the same panel or Back to it: panels that
       remember a scroll place of their own (Elements) read this and start at the top */
    S.freshAt = was !== id && !S.cameBack ? Date.now() : 0;
    S.panel = id;
    S.panelOpts = opts || {};
    /* Opened by a selection while no panel was open: it floats over the canvas, so the canvas does not move (autoPanel). */
    root.classList.toggle('panel-float', !!(typeof AUTO !== 'undefined' && AUTO && AUTO.floatNext));
    if (typeof AUTO !== 'undefined' && AUTO) AUTO.floatNext = false;
    if (S.panelOut) guard('reopen', function () { S.panelOut(true); });   /* reopened while sliding out: it stays */
    else if (!was && !root.classList.contains('panel-float')) guard('canvas hold', function () { glideMark(); panelHold(); });
    S.panelOut = null; S.sheetOut = null;
    panelSync();
    guard('draw ' + id, function () { renderPanel(false, true); });
    if (PM.gen !== gen) return;   /* the panel asked for another panel (or closed itself) while it drew */
    /* The frame comes in with its contents on its first frame: the contents do not fade in a second time inside it (the class
       stays until the panel is drawn again, so the fade never starts late either). */
    if (!was && !isPhone()) E.panel.classList.add('is-swift');   /* desktop only: on a phone the contents' 4 px rise is what keeps a drilled panelkit page from scrolling sideways (studio.css) */
    if (!was && !isPhone() && !root.classList.contains('panel-float')) guard('canvas move', function () { panelCanvasTo(false); });   /* (opened again mid-close: from where it is) */
    if (isPhone()) guard('sheet', function () { openSheet(prefSnap(id, S.panelOpts)); });
    else setTimeout(function () { if (PM.gen === gen) pmRested(); }, was ? 0 : 220);
    panelUrl(id);
    if (!was && !root.classList.contains('panel-float')) refitSoon();
    fitToolbarSoon();
  }
  function closePanel() {
    if (!S.panel) return;
    var gen = pmBegin();
    if (S.panel === 'draw') guard('draw', stopDraw);
    guard('keep', keepNote);
    fire('panel-close', S.panel);
    var spec0 = S.panelSpec;
    if (spec0 && spec0.close) guard('close ' + S.panel, function () { spec0.close(ctx); });
    if (PM.gen !== gen || !S.panel) return;   /* leaving it opened (or closed) something: that request is the one that counts */
    var restore = E.panel.contains(document.activeElement);
    var closedId = S.panel;
    var closedHome = homeOf(S.panel, S.panelOpts) || closedId;
    if (S.pinned === closedId) S.pinned = null;
    S.panel = null;
    S.panelSpec = null;
    panelSync();
    /* The frame leaves (hidePanelFrame) and the sheet slides out (closeSheet). Whatever goes wrong there, the frame is
       hidden and the room given back: a closed panel is never left on screen. */
    var ok = false;
    guard('hide frame', function () { hidePanelFrame(gen); var out = S.sheetOut; closeSheet(out); ok = true; });
    if (!ok) guard('hide frame at once', function () { panelRepair(['the panel could not leave']); });
    panelUrl(null);
    refitSoon();
    fitToolbarSoon();
    if (restore) {
      var host = isPhone() ? E.tabs : E.rail;
      var b = host.querySelector('[data-panel-btn="' + closedHome + '"]:not([hidden])') || (isPhone() && E.tabs.querySelector('[data-panel-btn="more"]')) || host.querySelector('[data-panel-btn]');
      if (b) try { b.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  /* ---------- The page against the state (docs/PANELS.md, "Invariants") ----------
     panelCheck(rest) lists what on the page disagrees with the state, in plain words; an empty list is a sound page.
     `rest`: the page should be at rest (no motion due), so what a motion leaves behind counts too. Tests call it after
     every step (LEStudio.panels.check); the watchdog calls it after every request. */
  var PM_REST = 760;   /* a sheet takes 340 ms at most, its timer 120 ms more: by now a request is at rest */
  function panelMarks() {   /* which buttons the state highlights: [button, on] */
    var home = homeOf(S.panel, S.panelOpts), secondary = !!S.panel && PRIMARY.indexOf(home) < 0, out = [];
    root.querySelectorAll('[data-panel-btn]').forEach(function (b) {
      var id = b.getAttribute('data-panel-btn');
      out.push([b, !!S.panel && (id === S.panel || id === home) || (id === 'more' && secondary && b.parentNode === E.tabs)]);
    });
    return out;
  }
  function panelBusy() {
    return !!(S.scrub || (typeof sheetGrab !== 'undefined' && sheetGrab && sheetGrab.busy()) || (isPhone() && sheetDrv && sheetDrv.moving()) || CM.moving);
  }
  function panelCheck(rest) {
    var out = [], id = S.panel, p = E.panel, phone = isPhone();
    if (id && !PANELS[id]) out.push('the open panel "' + id + '" does not exist');
    if ((root.getAttribute('data-panel') || '') !== (id || '')) out.push('data-panel is "' + root.getAttribute('data-panel') + '", the state says "' + (id || '') + '"');
    if (root.classList.contains('has-panel') !== !!id) out.push('has-panel is ' + !id + ' with ' + (id || 'nothing') + ' open');
    if (id && p.hidden) out.push(id + ' is open but its frame is hidden');
    if (id && !p.hidden) {
      var built = E.panelBody.getAttribute('data-built');
      if (built !== id) out.push(id + ' is open but the contents are those of ' + (built || 'nothing'));
      else if (!E.panelBody.firstChild) out.push(id + ' is open and empty');
    }
    panelMarks().forEach(function (m) {
      if ((m[0].getAttribute('aria-pressed') === 'true') !== m[1]) out.push('the ' + m[0].getAttribute('data-panel-btn') + ' button is ' + (m[1] ? 'not ' : '') + 'highlighted with ' + (id || 'nothing') + ' open');
    });
    if (phone) {
      if (root.classList.contains('sheet-open') !== !!id) out.push('the sheet is ' + (id ? 'not ' : '') + 'marked open with ' + (id || 'nothing') + ' open');
      var ds = root.getAttribute('data-sheet');
      if (id && (SNAPS.indexOf(ds) < 0 || ds !== S.sheet)) out.push('the sheet is marked "' + ds + '", the state says "' + S.sheet + '"');
      if (!id && ds) out.push('the sheet is marked "' + ds + '" with nothing open');
    }
    if (!rest) return out;
    if (S.panelOut || S.sheetOut) out.push('a closing panel has not finished leaving');
    if (!id && !p.hidden) out.push('nothing is open but the frame still shows');
    if (p.classList.contains('is-closing')) out.push('the frame is still marked as leaving');
    if (CM.moving || CM.held || sheetHeld) out.push('the canvas is still held for a motion');
    var room = parseFloat(root.style.getPropertyValue('--sheet-h')) || 0;
    if (!phone) {
      if (root.classList.contains('sheet-open') || root.hasAttribute('data-sheet')) out.push('a sheet is marked open on a wide screen');
      return out;
    }
    if (root.classList.contains('sheet-drag')) out.push('the sheet is still marked as dragged');
    if (root.classList.contains('is-scrubbing')) out.push('the sheet is still marked as shrunk to a slider');
    if (p.classList.contains('le-moving') || p.style.transform || p.style.willChange) out.push('the sheet still carries a motion (' + (p.style.transform || 'marked moving') + ')');
    [p, E.main].forEach(function (n) { if (n && (parseFloat(n.style.getPropertyValue('--sheet-h')) || 0) !== room) out.push('the room on ' + n.id + ' is ' + n.style.getPropertyValue('--sheet-h') + ', the sheet has ' + room + 'px'); });
    if (!id) { if (room) out.push('nothing is open but the page keeps ' + room + 'px for a sheet'); return out; }
    if (root.classList.contains('is-texting') || !root.getClientRects().length || p.hidden) return out;   /* the sheet steps aside while words are typed */
    var snaps = sheetSnaps(), want = snaps[S.sheet];
    if (S.sheet !== 'peek' && Math.abs(room - want) > 2) out.push('the ' + S.sheet + ' sheet has ' + room + 'px, it should have ' + want + 'px');
    if (S.sheet === 'peek' && (room < 40 || room > snaps.half + 2)) out.push('the peek sheet has ' + room + 'px');
    var r = p.getBoundingClientRect(), shown = Math.round(innerHeight - r.top);
    if (Math.abs(shown - room) > 3) out.push('the sheet shows ' + shown + 'px, it should show ' + room + 'px');
    return out;
  }
  /* The page is made to say what the state says, without motion. Reached only when something went wrong (a bug, or a
     browser that dropped an event and a timer): it is counted, logged and warned about. */
  function panelRepair(bad) {
    PM.repairs++;
    pmNote('repair', (bad || []).join('; '));
    try { console.warn('JustEdit panels: put right: ' + (bad || []).join('; ')); } catch (e) {}
    var id = S.panel, p = E.panel;
    if (id && !PANELS[id]) { S.panel = null; S.panelSpec = null; id = null; }
    if (typeof sheetGrab !== 'undefined' && sheetGrab) guard('grab', function () { sheetGrab.cancel(); });
    root.classList.remove('sheet-drag');
    if (!S.scrub) root.classList.remove('is-scrubbing');
    p.classList.remove('is-closing');
    var out = S.panelOut;
    S.panelOut = null; S.sheetOut = null;
    if (out) guard('leave', function () { out(true); });
    panelSync();
    if (id) {
      if (E.panelBody.getAttribute('data-built') !== id || !E.panelBody.firstChild) guard('draw ' + id, function () { renderPanel(); });
      if (isPhone()) {
        if (SNAPS.indexOf(S.sheet) < 0) S.sheet = 'half';
        root.classList.add('sheet-open');
        root.setAttribute('data-sheet', S.sheet);
        var px = sheetSnaps()[S.sheet];
        if (sheetOn()) guard('sheet', function () { sheetDrv.jump(px); });
        sheetRoomSet(px);
      }
    }
    if (!id || !isPhone()) {
      root.classList.remove('sheet-open');
      root.removeAttribute('data-sheet');
      if (sheetDrv) guard('sheet', function () { sheetDrv.jump(0); });
      sheetRoomSet(0);
    }
    if (!id) guard('hide', panelGone);
    if (!sheetDrv || !sheetDrv.moving()) { p.style.transform = ''; p.style.willChange = ''; p.style.transition = ''; p.style.height = ''; p.classList.remove('le-moving'); }
    guard('canvas', function () { sheetFree(); panelFree(); if (CM.moving) canvasRelease(); });
    PM.pending = false;
    refitSoon(0);
    fitToolbarSoon();
  }
  /* A press whose end never arrives. Phones lose a pointerup now and then (the pressed node was drawn again, the app
     was switched away, a system gesture took the touch). Whatever a press switched on is switched off by end() when a
     new first finger goes down somewhere else, when the last finger has left the screen, or when the page is hidden or
     loses focus. on() says whether there is anything to end; inside `own` a new press belongs to the same job. */
  var LOST = [];
  function lostTouch(on, end, own) { LOST.push({ on: on, end: end, own: own || null }); }
  function lostRun(e) {
    LOST.forEach(function (x) {
      if (e && x.own && e.target && x.own.contains(e.target)) return;
      guard('lost press', function () { if (x.on()) x.end(); });
    });
  }
  window.addEventListener('pointerdown', function (e) { if (e.isPrimary) lostRun(e); }, true);
  ['touchend', 'touchcancel'].forEach(function (n) {
    window.addEventListener(n, function (e) { if (!e.touches || !e.touches.length) setTimeout(function () { lostRun(null); }, 80); }, true);
  });
  window.addEventListener('blur', function () { lostRun(null); });
  window.addEventListener('pagehide', function () { lostRun(null); });
  /* A scroll that starts on a slider leaves the slider as it was. A finger that lands on a slider's track moves the knob
     there at once (Chromium), and the knob follows the finger's sideways drift; if the touch then turns out to be a scroll
     (the browser takes it: pointercancel), the value it had is put back, with the events a change sends. */
  (function () {
    var held = null;
    document.addEventListener('pointerdown', function (e) {
      held = null;
      var t = e.target;
      if (e.pointerType === 'mouse' || !t || !t.matches || !t.matches('input[type="range"]')) return;
      held = { el: t, v: t.value, id: e.pointerId };
    }, true);
    document.addEventListener('pointerup', function () { held = null; }, true);
    document.addEventListener('pointercancel', function (e) {
      var k = held;
      held = null;
      if (!k || k.id !== e.pointerId || !k.el.isConnected || k.el.value === k.v) return;
      k.el.value = k.v;
      guard('slider back', function () {
        k.el.dispatchEvent(new Event('input', { bubbles: true }));
        k.el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }, true);
  })();
  /* The page itself never scrolls (the editor fills the screen), but iOS slides it up under the keyboard to show a field,
     and a scrollIntoView can push a body that hides its overflow. Once no field has the focus it goes back to the top, so
     no strip of the page is left out of reach above the screen. */
  function pageHome() {
    var a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    var de = document.documentElement, b = document.body;
    if (window.scrollY || window.scrollX || de.scrollTop || b.scrollTop || de.scrollLeft || b.scrollLeft) { window.scrollTo(0, 0); de.scrollTop = de.scrollLeft = 0; b.scrollTop = b.scrollLeft = 0; }
  }
  document.addEventListener('focusout', function () { setTimeout(pageHome, 150); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { setTimeout(pageHome, 150); });
  window.addEventListener('scroll', function () { setTimeout(pageHome, 0); }, { passive: true });
  /* Back from another app, out of the back-forward cache, or turned: the page is checked against the state again. */
  document.addEventListener('visibilitychange', function () { if (document.hidden) lostRun(null); else panelSettleSoon(160); });
  window.addEventListener('pageshow', function () { panelSettleSoon(160); });
  window.addEventListener('orientationchange', function () { panelSettleSoon(PM_REST); });
  /* The watchdog: once the page should be at rest it is checked, and put right if it is not. While a finger moves the
     sheet or a motion still runs it waits (those end by themselves: every one has a timer). */
  function panelSettleSoon(ms) { clearTimeout(PM.dog); PM.waits = 0; PM.dog = setTimeout(panelSettle, ms || PM_REST); }
  function panelSettle() {
    PM.dog = 0;
    if (panelBusy() && (PM.waits = (PM.waits || 0) + 1) < 14) { PM.dog = setTimeout(panelSettle, 400); return; }
    PM.waits = 0;
    var bad = guard('check', function () { return panelCheck(true); }) || [];
    if (bad.length) guard('repair', function () { panelRepair(bad); });
    if (PM.pending && !panelBusy()) pmRested();
  }
  /* Wider than a phone, a closing panel leaves the layout at once (studio.css #sx-panel.is-closing lifts it over the canvas
     edge), so the canvas takes the room back straight away and glides there (glideFit) while the panel slides and fades out
     on top. It is hidden when that ends (a timer stands in if the end never comes). Phones keep their sheet; reduced motion,
     a hidden tab, or a skin that turns the motion off hide it at once. Hidden means display: none, so assistive tech no
     longer sees it either. */
  function panelGone() {
    var p = E.panel;
    p.classList.remove('is-closing');
    root.classList.remove('panel-float');
    p.hidden = true;
    if (p._back) { try { p._back.cancel(); } catch (e) {} p._back = null; }
    p.style.animation = '';   /* hidden first: the slide in is ready for the next open and does not start now */
    guard('keep', keepStash);
    E.panelBody.innerHTML = '';
    E.panelBody.removeAttribute('data-built');
    lazySweep();
  }
  function hidePanelFrame(gen) {
    var p = E.panel;
    /* (a panel opened since: this frame is that panel's now and stays) */
    function gone() { if (S.panel || (gen && PM.gen !== gen)) return; panelGone(); pmRested(); }
    if (S.panelOut) S.panelOut(true);
    if (p.hidden) return gone();
    if (!root.classList.contains('panel-float')) { glideMark(); panelHold(); }
    /* Phone, with the sheet driver: the sheet slides out (closeSheet), then it is hidden. Opened again meanwhile, it stays. */
    if (isPhone() && typeof sheetOn === 'function' && sheetOn() && !reduced() && !document.hidden) {
      var live = true;
      var out = S.panelOut = function (keep) { if (!live) return; live = false; clearTimeout(outT); if (S.panelOut === out) { S.panelOut = null; S.sheetOut = null; } if (!keep) gone(); };
      S.sheetOut = function () { if (live) out(false); };
      /* the sheet's own "I have left" is not waited for alone (a slide out takes 340 ms at most) */
      var outT = setTimeout(function () { if (live) { pmNote('timer', 'the sheet did not say it had left'); out(false); } }, 900);
      return;
    }
    if (isPhone() || reduced() || document.hidden) { panelFree(); return gone(); }
    if (p._back) { p._back.cancel(); p._back = null; }
    p.style.animation = '';   /* (left off by panelBack) the leave below takes over */
    p.classList.add('is-closing');
    if (getComputedStyle(p).animationName !== 'sx-panel-leave') { panelFree(); return gone(); }
    panelCanvasTo(true);
    function onEnd(e) { if (e.target === p && e.animationName === 'sx-panel-leave') done(false); }
    function done(keep) {
      clearTimeout(t);
      p.removeEventListener('animationend', onEnd);
      S.panelOut = null;
      if (keep) { panelBack(p); return; }
      gone();
    }
    var t = setTimeout(function () { done(false); }, 260);
    p.addEventListener('animationend', onEnd);
    S.panelOut = done;
  }
  /* Opened again while it slides out: it turns around from where it shows (opacity and offset as they are this frame), not
     from the start of the slide in. The stylesheet slide stays off (inline) until the frame is hidden, so it does not start
     over when this ends; closing again takes it back (hidePanelFrame). */
  function panelBack(p) {
    var cs = getComputedStyle(p), o = +cs.opacity, tf = cs.transform;
    p.classList.remove('is-closing');
    if (!(o < 0.99) || typeof p.animate !== 'function' || reduced()) return;
    p.style.animation = 'none';
    try {
      p._back = p.animate([{ opacity: o, transform: tf && tf !== 'none' ? tf : 'none' }, { opacity: 1, transform: 'none' }],
        { duration: Math.max(120, Math.round(200 * (1 - o))), easing: (LE.motion && LE.motion.ease && LE.motion.ease.out) || 'cubic-bezier(0.23, 1, 0.32, 1)' });
    } catch (e) { p._back = null; }
  }
  /* Desktop: the canvas frame moves with the panel, on the panel's time and curve (canvasTo, with the sheet code). Held
     before the layout changes (where glideMark marks the page), moved once the new layout is in place (the panel shown, or
     lifted out of the layout to leave), let go when the motion ends. With it the glide is not needed (GLIDE goes); without
     holdTo, or when nothing should travel, nothing here runs and glideFit moves the page as before.
     PANEL_HOLD: while a holdTo runs the scene's view(), screenRect(), pageRect() and pointer input all use the view it goes
     to (le-objects.js), so reads made during the move agree with each other and with where the page lands; a press during
     the move stops it where the page is seen (canvasStop reads scene.shownView()). */
  var PANEL_HOLD = false;
  function panelHold() {
    if (!PANEL_HOLD || !canvasMoves() || isPhone() || isTablet() || reduced() || document.hidden || !S.project || !scene._doc || xpOn()) return;
    if (LE.motion && LE.motion.still && LE.motion.still()) return;
    if (!CM.held) { scene.hold(true); CM.held = true; }
    clearTimeout(CM.t);
    CM.t = setTimeout(panelFree, 1000);   /* never left held */
  }
  function panelCanvasTo(closing) {
    if (!CM.held) return;
    var el = E.sceneEl, r = el.getBoundingClientRect(), ms = closing ? 150 : 200;
    var to = canvasTarget(el.clientWidth, el.clientHeight);
    to.left = r.left; to.top = r.top;
    if (canvasTo(to, ms, (LE.motion && LE.motion.ease && LE.motion.ease.out) || 'cubic-bezier(0.23, 1, 0.32, 1)')) GLIDE = null;
    clearTimeout(CM.t);
    CM.t = setTimeout(panelFree, ms + 20);
  }
  function panelFree() {
    clearTimeout(CM.t); CM.t = 0;
    if (!CM.held) return;
    CM.held = false;
    var moved = CM.moving;
    canvasRelease();
    if (moved) refitSoon(0);
  }
  /* The canvas moves once when a panel opens or closes. The page is fitted in its new space at once (the stage observer, not a
     timer) and then glides there from where it was: a transform on the scene, so the compositor does the frames and the scene
     is drawn once, not every frame. */
  var GLIDE = null;
  /* hold: a press mid-glide keeps the page where the person sees it (so the click lands on what is under the pointer). */
  function glideStop(hold) {
    var el = E.sceneEl, m = null;
    if (hold) canvasStop();
    if (!el.style.transform && !el.style.transition) return;
    if (hold && el.style.transform && scene.setView) {
      try { m = new DOMMatrixReadOnly(getComputedStyle(el).transform); } catch (e) { m = null; }
    }
    clearTimeout(S.glideT);
    el.style.transition = 'none'; el.style.transform = ''; el.style.transformOrigin = '';
    if (m && !m.isIdentity) {
      var v = scene.view();
      /* the transform scales about (panX, panY) then moves by (e, f): the page now sits at pan + (e, f), zoom x a */
      S.fitting = true; scene.setView(v.zoom * m.a, v.panX + m.e, v.panY + m.f); S.fitting = false;
      /* finish the move once the press is over */
      if (S.autoFit) window.addEventListener('pointerup', function done() {
        window.removeEventListener('pointerup', done, true);
        setTimeout(function () { if (!S.autoFit || S.pointer) return; glideMark(); if (GLIDE) glideFit(); }, 0);
      }, true);
    }
  }
  function glideMark() {
    GLIDE = null;
    glideStop();
    if (isPhone() || isTablet() || reduced() || !S.project || !S.autoFit || !scene.view || !scene._doc || xpOn()) return;
    if (LE.motion && LE.motion.keyboard && LE.motion.keyboard()) return;   /* opened or closed from the keyboard: the page goes there at once, as the panel does */
    var r = E.sceneEl.getBoundingClientRect(), v = scene.view();
    GLIDE = { x: r.left + v.panX, y: r.top + v.panY, z: v.zoom, at: Date.now() };
  }
  function glideFit() {
    var g = GLIDE, el = E.sceneEl;
    GLIDE = null;
    clearTimeout(S.roT);
    fit();
    var r = el.getBoundingClientRect(), v = scene.view();
    var s = g.z / v.zoom, dx = g.x - (r.left + v.panX), dy = g.y - (r.top + v.panY);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(s - 1) < 0.005) return;
    clearTimeout(S.glideT);
    el.style.transition = 'none';
    el.style.transformOrigin = v.panX + 'px ' + v.panY + 'px';
    el.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
    requestAnimationFrame(function () {
      if (!el.style.transform) return;   /* stopped by a press meanwhile */
      el.style.transition = 'transform 0.2s cubic-bezier(0.23, 1, 0.32, 1)';
      el.style.transform = '';
      S.glideT = setTimeout(function () { el.style.transition = ''; el.style.transformOrigin = ''; }, 260);
    });
  }
  /* ---------- Panels kept, not rebuilt (speed plan S3) ----------
     Building a panel is the slow part of opening it. A panel that is left (closed, or another one opened) while nothing
     it could depend on has changed is not thrown away: its contents move, still in the document but hidden, to a holder at
     the end of the page, and come back as they are when the same panel is asked for again with the same options.
     "Nothing has changed" is strict, so a kept panel can never show something a fresh one would not:
       - KEEP.epoch moves on every change of the design, the selection, the tool or the history, on every command, on
         anything typed or picked anywhere, on any click or key inside the panel, a popover or a dialog, on every save and
         on every project start. One step and every kept panel is dropped.
       - the options the panel was opened with must be plain values and still be what they were (a panel that changed
         its own options has moved on); the panel's spec and render function must be the ones that built it (a module that
         arrived later builds a different panel); the same screen class, project and loaded modules.
       - a panel still loading (aria-busy) is not kept, nor one with a close() of its own or `keep: false`
         (`keep: true` on a spec opts a panel with close() in).
     ctx.renderPanel() always builds: that is how modules refresh. Only opening a panel may reuse. */
  var KEEP = { epoch: 0, built: null, list: [], holder: null, max: 3, dropT: 0 };
  function keepBump() {
    KEEP.epoch++;
    if (KEEP.list.length && !KEEP.dropT) KEEP.dropT = setTimeout(function () { KEEP.dropT = 0; keepSweep(); }, 400);
  }
  function keepMods() { try { return LE.modules && LE.modules.list ? LE.modules.list().filter(function (m) { return m.loaded; }).length : 0; } catch (e) { return 0; } }
  function keepKey(id, o) {
    var parts = [];
    var ks = Object.keys(o || {}).sort();
    for (var i = 0; i < ks.length; i++) {
      var v = o[ks[i]];
      var plain = function (x) { return x == null || typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean'; };
      if (Array.isArray(v) && v.every(plain)) { parts.push(ks[i] + '=[' + JSON.stringify(v) + ']'); continue; }
      if (!plain(v)) return null;   /* a callback, a node, an object: not comparable */
      parts.push(ks[i] + '=' + typeof v + ':' + v);
    }
    return [id, isPhone() ? 'p' : isTablet() ? 't' : 'd', S.project ? S.project.id : '', S.tool, S.preview ? 1 : 0, xpOn() ? 1 : 0, keepMods(), parts.join('&')].join('|');
  }
  function keepDrop(k) { if (k.box && k.box.parentNode) k.box.parentNode.removeChild(k.box); k.box = null; lazySweep(); }
  function keepSweep() {
    KEEP.list = KEEP.list.filter(function (k) { if (k.epoch === KEEP.epoch) return true; keepDrop(k); return false; });
    while (KEEP.list.length > KEEP.max) keepDrop(KEEP.list.shift());
  }
  /* What the body looks like just before its panel is told it is closing (modules take their body classes off then). */
  function keepNote() { var b = KEEP.built; if (b) { b.cls = E.panelBody.className; b.top = E.panelBody.scrollTop; } }
  /* The body is about to be emptied: its contents are kept when they qualify. */
  function keepStash() {
    var b = KEEP.built, body = E.panelBody;
    KEEP.built = null;
    if (!b || !body.firstChild) return;
    var spec = b.spec;
    KEEP.why = '';
    if (spec.keep === false || (spec.close && spec.keep !== true)) { KEEP.why = b.id + ': has close'; return; }
    if (b.epoch !== KEEP.epoch) { KEEP.why = b.id + ': something changed'; return; }
    if (b.key == null || b.key !== keepKey(b.id, b.opts)) { KEEP.why = b.id + ': options moved'; return; }
    if (PANELS[b.id] !== spec || spec.render !== b.render) { KEEP.why = b.id + ': another builder'; return; }
    if (body.querySelector('[aria-busy="true"]')) {   /* (rows that load when scrolled to keep their placeholders: those are fine) */ KEEP.why = b.id + ': still loading'; return; }
    KEEP.list = KEEP.list.filter(function (k) { if (k.id !== b.id) return true; keepDrop(k); return false; });   /* one kept copy per panel */
    if (!KEEP.holder) {
      KEEP.holder = document.createElement('div');
      KEEP.holder.id = 'sx-panel-keep'; KEEP.holder.hidden = true; KEEP.holder.setAttribute('aria-hidden', 'true');
      document.body.appendChild(KEEP.holder);
    }
    var box = document.createElement('div');
    box.setAttribute('data-kept', b.id);
    while (body.firstChild) box.appendChild(body.firstChild);
    KEEP.holder.appendChild(box);
    b.box = box;
    if (b.cls == null) { b.cls = body.className; b.top = 0; }
    KEEP.list.push(b);
    keepSweep();
  }
  /* The kept contents for this panel and these options, if they still stand. */
  function keepTake(id, opts, spec) {
    var key = keepKey(id, opts);
    if (key == null) return null;
    for (var i = KEEP.list.length - 1; i >= 0; i--) {
      var k = KEEP.list[i];
      if (k.ask !== key) continue;
      KEEP.list.splice(i, 1);
      if (k.epoch !== KEEP.epoch || k.spec !== spec || k.render !== spec.render || !k.box) { keepDrop(k); return null; }
      return k;
    }
    return null;
  }
  function renderPanel(keepScroll, reuse) {
    var spec = PANELS[S.panel];
    if (!spec) return;
    var now = Date.now();
    E.panel.classList.toggle('is-swift', now - (S.renderAt || 0) < 250);   /* drawn again straight away: no fade */
    S.renderAt = now;
    var spec0 = S.panelSpec;
    if (spec0 && spec0 !== spec && spec0.close) guard('close', function () { spec0.close(ctx); });
    if (PANELS[S.panel] !== spec) return;   /* leaving the last panel opened another one: that request drew it */
    S.panelSpec = spec;
    var top = keepScroll ? E.panelBody.scrollTop : 0;
    var built = S.panel, builtGen = PM.gen;
    root.setAttribute('data-home', homeOf(S.panel, S.panelOpts) || '');
    var title = guard('title', function () { return shellTitle(S.panel, S.panelOpts) || (typeof spec.title === 'function' ? spec.title(ctx, S.panelOpts) : spec.title); });
    if (title == null || title === '') title = typeof spec.title === 'string' && spec.title ? spec.title : 'Tool';
    E.panelHead.innerHTML = (S.panelOpts.back ? '<button type="button" class="sx-iconbtn has-label" data-cmd="panelBack" aria-label="Back" title="Back">' + ic('back') + '<span>Back</span></button>' : '') +
      '<div class="sx-panel-title"><span class="sx-eyebrow">' + esc(spec.eyebrow || 'Studio') + '</span><h2>' + esc(title) + '</h2></div>' +
      '<button type="button" class="sx-iconbtn sx-pin has-label" data-cmd="pinPanel" aria-pressed="' + (S.pinned === S.panel) + '" aria-label="Pin this panel" title="Pin: this panel stays here when you pick something in your design">' + ic('pin') + '<span>' + (S.pinned === S.panel ? 'Pinned' : 'Pin') + '</span></button>' +
      '<button type="button" class="sx-iconbtn has-label" data-cmd="closePanel" aria-label="Close panel" title="Close panel">' + ic('x') + '<span>Close</span></button>';
    E.panel.setAttribute('aria-label', String(title || 'Tool panel'));
    var same = KEEP.built && KEEP.built.id === S.panel && KEEP.built.opts === S.panelOpts;   /* drawn again in place: nothing to keep */
    if (same) KEEP.built = null; else guard('keep', keepStash);
    var kept = reuse === true && !keepScroll ? guard('kept panel', function () { return keepTake(S.panel, S.panelOpts, spec); }) || null : null;
    E.panelBody.innerHTML = '';
    E.panelBody.setAttribute('data-built', built);   /* whose contents these are (panelCheck) */
    lazySweep();
    if (kept) {
      /* The panel's own code holds the options object it was built with: that one stays the panel's options. */
      if (typeof AUTO !== 'undefined' && AUTO && AUTO.opts === S.panelOpts) AUTO.opts = kept.opts;
      S.panelOpts = kept.opts;
      E.panelBody.className = kept.cls;
      while (kept.box.firstChild) E.panelBody.appendChild(kept.box.firstChild);
      keepDrop(kept);
      /* its scroll place only on the way back from a panel it led to (Back); opened from a tab, or closed and opened
         again, a panel starts at its top like every other */
      top = spec.keepScroll && S.cameBack ? kept.top || 0 : 0;
      kept.cls = null;
      KEEP.built = kept;
      E.panel.setAttribute('data-kept', '1');
    } else {
      E.panel.removeAttribute('data-kept');
      /* ask: the options as asked for; key: as the panel left them once built (many fill in their defaults) */
      var ask = keepKey(S.panel, S.panelOpts), bkey = ask;
      try { photoTabs(); spec.render(ctx, E.panelBody, S.panelOpts); } catch (err) {
        console.error(err);
        PM.errors++; pmNote('error', 'draw ' + built + ': ' + ((err && err.message) || err));
        bkey = null;
        /* Plain words and a way on, inside the panel that failed: never the panel before it, never an empty sheet. */
        if (PM.gen === builtGen && S.panel === built) {
          E.panelBody.innerHTML = '';
          E.panelBody.appendChild(ui.empty('This did not open', 'Something went wrong while opening it. Your design is safe.'));
          var again = h('<button type="button" class="btn btn-ghost btn-sm sx-panel-retry" data-panel-retry>Try again</button>');
          again.onclick = function () { if (S.panel === built) renderPanel(); };
          E.panelBody.appendChild(again);
        }
      }
      /* The panel asked for another panel (or closed) while it drew: what is on screen is that request's, not this one's. */
      if (PM.gen !== builtGen || !S.panel) return;
      /* (a panel that renamed itself while it drew, the way aliases did before `alias`: the state is taken as it left it) */
      if (S.panel !== built) { if (!PANELS[S.panel]) S.panel = built; else { built = S.panel; spec = S.panelSpec || PANELS[built]; S.panelSpec = spec; } E.panelBody.setAttribute('data-built', built); panelSync(); }
      if (bkey != null) bkey = keepKey(S.panel, S.panelOpts);
      KEEP.built = { id: S.panel, ask: ask, key: bkey, opts: S.panelOpts, spec: spec, render: spec.render, epoch: KEEP.epoch, cls: null, top: 0, box: null };
    }
    topY = top; sheetTopAway(false);
    E.panelBody.scrollTop = top;
    if (kept) { if (typeof spec.reopen === 'function') { try { spec.reopen(ctx, E.panelBody, S.panelOpts); } catch (err) { console.error(err); } } fire('panel-reopen', S.panel); }
    if (PM.gen !== builtGen || S.panel !== built) return;
    markRail();
    guard('scrollers', markScrollers);
    setTimeout(markScrollers, 400);
    if (S.sheet === 'peek' && Date.now() - (S.sheetAt || 0) < 900) setTimeout(wholeRows, 360);
  }
  /* A panel that drew itself while the sheet rose to its peek (its code was still downloading): the peek fits its rows. */
  function wholeRows() {
    if (!isPhone() || !S.panel || S.sheet !== 'peek' || S.scrub || !root.classList.contains('sheet-open') || root.classList.contains('sheet-drag')) return;
    var px = sheetSnaps().peek;
    if (Math.abs(px - sheetRoom()) > 6) setSheet(px, true);
  }
  /* Edit photo (spec §7.6): Adjust · Filters · Looks are one rail item. Until a real PANELS.photo exists (WP4), the shell puts
     the segmented tabs on top of whichever of the three panels is open; a tab opens its panel. */
  function photoTabs() {
    var cur = PHOTO_TABS.filter(function (x) { return x[2] === S.panel; })[0];
    if (!cur || PANELS.photo) return;
    var row = h('<div class="sx-tabs-row sx-photo-tabs" role="tablist" aria-label="Edit photo" data-le-help="photo.tabs" data-le-help-at="none"></div>');
    PHOTO_TABS.forEach(function (t) {
      if (!PANELS[t[2]]) return;
      var b = h('<button type="button" role="tab" data-photo-tab="' + t[0] + '" aria-selected="' + (t === cur) + '" tabindex="' + (t === cur ? 0 : -1) + '">' + esc(t[1]) + '</button>');
      b.onclick = function () { if (t !== cur) openPanel(t[2], { sheet: S.sheet }); };
      row.appendChild(b);
    });
    row.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var bs = [].slice.call(row.querySelectorAll('button'));
      var i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      bs[(i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length].click();
      setTimeout(function () { var on = E.panelBody.querySelector('.sx-photo-tabs [aria-selected="true"]'); if (on) on.focus(); }, 0);
    });
    E.panelBody.appendChild(row);
  }
  /* Rows that scroll sideways inside a panel (tab strips, chip rows) fade at the edge that has more, so people know. */
  var SCROLLERS = '.sx-tabs-row, .sx-chips.is-scroll, .sx-cg-chips, .sx-stock-provs, .sx-rep-tabs, .sx-wi-rail';
  function markScroller(n) {
    var more = n.scrollWidth > n.clientWidth + 2;
    n.classList.toggle('sx-fade-r', more && n.scrollLeft + n.clientWidth < n.scrollWidth - 2);
    n.classList.toggle('sx-fade-l', more && n.scrollLeft > 2);
  }
  function markScrollers() { if (S.panel) E.panelBody.querySelectorAll(SCROLLERS).forEach(markScroller); }
  E.panelBody.addEventListener('scroll', function (e) { var n = e.target; if (n && n.matches && n.matches(SCROLLERS)) markScroller(n); }, true);
  /* ---------- Phone: the sheet's top takes little room ----------
     At rest it is one row for the title and one line for search and filters (studio-shell.css, "The sheet's top"). Scrolled
     down, that line slides away and the content has the whole sheet; scrolled up a little, it is back. It moves by transform
     alone (its place in the flow is kept), so nothing shifts under the finger. */
  /* What each sticky row holds, as classes for studio-shell.css ("The sheet's top"): written when the panel's contents
     change, so the stylesheet needs no :has() (which cost every panel opening about as much style work again). */
  function stickyKinds() {
    var list = E.panelBody.querySelectorAll('.pk-sticky'), i, n, k, c, hs, hc, ht, t;
    for (i = 0; i < list.length; i++) {
      n = list[i]; hs = hc = ht = false;
      for (k = n.firstElementChild; k; k = k.nextElementSibling) {
        c = k.classList;
        if (c.contains('pk-search')) hs = true;
        else if (c.contains('pk-chips') || c.contains('ph-chips')) hc = true;
        else if (c.contains('ph-tools') && !k.hidden) { for (t = k.firstElementChild; t; t = t.nextElementSibling) if (t.classList.contains('pk-search')) ht = true; }
      }
      c = n.classList;
      if (c.contains('pk-has-s') !== hs) c.toggle('pk-has-s', hs);
      if (c.contains('pk-has-c') !== hc) c.toggle('pk-has-c', hc);
      if (c.contains('pk-has-sc') !== (hs && hc)) c.toggle('pk-has-sc', hs && hc);
      if (c.contains('pk-has-t') !== ht) c.toggle('pk-has-t', ht);
    }
  }
  if (window.MutationObserver) new MutationObserver(stickyKinds).observe(E.panelBody, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  var topY = 0;
  function sheetTopAway(on) { if (E.panel.classList.contains('is-top-away') !== on) E.panel.classList.toggle('is-top-away', on); }
  E.panelBody.addEventListener('scroll', function () {
    var y = E.panelBody.scrollTop, dy = y - topY;
    if (!isPhone() && innerHeight > 480) { topY = y; return; }
    if (y < 72) { topY = y; sheetTopAway(false); return; }
    if (Math.abs(dy) < 8) return;   /* a resting finger trembles */
    topY = y;
    var a = document.activeElement;
    if (dy > 0 && a && a.matches('input, textarea') && a.closest('.sx-sticky') && E.panelBody.contains(a)) return;   /* typing a search: it stays */
    sheetTopAway(dy > 0);
  }, { passive: true });
  E.panelBody.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('.sx-sticky, .el-head, .sxe-tabs, .s3-bar')) sheetTopAway(false); });
  /* A field to type in, on a touch phone: the keyboard takes the lower half of the screen, which is where a sheet at half
     or at peek is. The sheet goes to full, so the field and what it finds are above the keys. */
  E.panelBody.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !isPhone() || !coarse() || !S.panel || S.sheet === 'full') return;
    var typed = t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|file|color|button|submit|image|reset|hidden)$/.test(t.type));
    if (typed) guard('sheet for typing', function () { openSheet('full'); });
  });
  /* ... and a field far down the list is brought into the upper half of the sheet (the keyboard has the lower half). Only
     the list moves, never the page. */
  E.panelBody.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !isPhone() || !coarse() || !S.panel) return;
    if (!(t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|file|color|button|submit|image|reset|hidden)$/.test(t.type)))) return;
    setTimeout(function () {
      if (document.activeElement !== t || !E.panelBody.contains(t)) return;
      var r = t.getBoundingClientRect(), b = E.panelBody.getBoundingClientRect(), vh = window.visualViewport ? window.visualViewport.height : innerHeight;
      var limit = Math.min(b.bottom, vh, b.top + innerHeight * 0.42);
      if (r.bottom > limit) E.panelBody.scrollTop += r.top - (b.top + 96);
    }, 380);
  });
  var refreshPanelSoon = debounce(function () {
    var spec = PANELS[S.panel];
    if (!spec || !spec.doc || S.pointer || S.preview) return;
    if (E.panel.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (S.panelDrag || S.scrub) return;
    if (typeof spec.doc === 'function') spec.doc(ctx, E.panelBody); else renderPanel(true);
  }, 260);

  /* ---------- Phone sheet: peek / half / full ---------- */
  function sheetSnaps() {
    var tabsH = E.tabs.offsetHeight || 64, headH = E.head.offsetHeight || 52;
    tabsRow = E.tabs.offsetHeight;   /* the tab bar's row, for the tool strip that rides on the sheet (sheetTabsH) */
    var avail = innerHeight - tabsH - headH;
    /* spec §6.17: half is 56 % (add panels show their first row of tiles), full 92 %. Half never takes the canvas below 40 %
       of the screen's height: what is being worked on is never a thumbnail. The sheet rises from the bottom edge
       behind the tab bar, which stays in view at peek and half (one tap moves to another panel; at full it steps aside), so
       each size adds the tab bar's height.
       With no design open yet (the start screen) full means the whole screen under the header: a page of its own. */
    return { peek: peekRows(Math.round(Math.min(avail * 0.3, 148)), Math.round(avail * 0.36)) + tabsH, half: halfSnap(Math.round(avail * (lowPhone() ? 0.75 : 0.56)) + tabsH, headH), full: S.project ? innerHeight - 8 : innerHeight - headH };
  }
  /* A small phone on its side (an iPhone SE is 667 x 331 there): the canvas keeps a quarter, so half still shows a few rows. */
  function lowPhone() { return innerHeight < 480; }
  /* Half, with the 40 % of the screen the canvas keeps: the header above it, the tool strip below it. */
  function halfSnap(px, headH) {
    if (!S.project) return px;
    return Math.max(160, Math.min(px, innerHeight - headH - (E.tool ? E.tool.offsetHeight : 0) - Math.ceil(innerHeight * (lowPhone() ? 0.25 : 0.4))));
  }
  /* The peek shows whole rows: from `base` px it grows (to `max` at most) to the first height that cuts no control or tile in
     half. Read when a motion starts and when the sheet rests, never per frame. */
  function peekRows(base, max) {
    if (!isPhone() || !S.panel || !E.panel || E.panel.hidden) return base;
    var chrome = E.grip.offsetHeight + E.panelHead.offsetHeight, top = E.panelBody.getBoundingClientRect().top;
    if (!chrome || E.panelBody.scrollTop > 4) return base;
    var edges = [], rows = [].slice.call(E.panelBody.querySelectorAll('button, input, select, textarea, label, h3, h4, a, canvas, img'), 0, 60);
    rows.forEach(function (n) {
      var r = n.getBoundingClientRect();
      if (r.height > 4 && r.width > 4 && r.top - top < max) edges.push([r.top - top, r.bottom - top]);
    });
    var tries = [base - chrome].concat(edges.map(function (e) { return Math.ceil(e[1]) + 10; })).filter(function (v) { return v >= base - chrome && v <= max - chrome; }).sort(function (a, b) { return a - b; });
    for (var i = 0; i < tries.length; i++) {
      var v = tries[i];
      if (!edges.some(function (e) { return e[0] < v - 6 && e[1] > v + 1; })) return chrome + v;
    }
    return base;
  }
  /* Speed plan M1 (the seam with le-motion.js). With the sheet driver the sheet keeps one box height while it moves and
     is carried by `transform` on the panel alone: the finger writes one property per frame, `--sheet-h` on the root is
     written once per motion (so the canvas area is laid out once), and the scene holds its last frame meanwhile
     (scene.hold) and is fitted once. Without the driver (the file did not arrive) the sheet works as it always did. */
  var sheetDrv = null, sheetHeld = 0, sheetGrab = null;
  function sheetHold() {
    if (!scene.hold) return;
    if (!sheetHeld) scene.hold(true);
    clearTimeout(sheetHeld);
    sheetHeld = setTimeout(sheetFree, 1500);   /* never left held: a motion that reports no end lets go by itself */
  }
  function sheetFree() {
    if (!sheetHeld) return;
    clearTimeout(sheetHeld); sheetHeld = 0;
    canvasRelease();
  }
  try {
    sheetDrv = LE.motion && LE.motion.sheet ? LE.motion.sheet(E.panel, {
      root: root, prop: '--sheet-h', readers: [E.main],
      max: function () { return S.sheetMax || (S.sheetMax = sheetSnaps().full); },
      /* the canvas area has its new size: one fit (moving with the sheet, the canvas lets go when the sheet rests instead) */
      onReserve: function () { if (CM && CM.moving) return; sheetFree(); refitSoon(0); },
      onRest: function () { var moved = !!CM && CM.moving; S.sheetMax = 0; sheetFree(); if (moved) refitSoon(0); placeToast(); pmRested(); },
      /* a settle starts: the held canvas frame goes where the page will be, on the sheet's time and curve (canvasTo) */
      onMove: function (px, ms, ease) { sheetCanvasTo(px, ms, ease); },
      /* the tool strip sits on the sheet's top edge at rest (the room the sheet keeps, studio.css .sheet-open .sx-main):
         it travels with the sheet instead of waiting below it and jumping up when the sheet rests */
      ride: { el: E.tool, y: function (px) { var t = sheetTabsH(); return Math.max(t, sheetRoom()) - Math.max(t, px); } }
    }) : null;
  } catch (e) { sheetDrv = null; }
  /* The room the page keeps for the sheet now (0 while it is not open: the class goes first when it closes) and the tab
     bar's row, read once per motion (sheetSnaps), never per frame. */
  var tabsRow = -1;
  function sheetTabsH() { if (tabsRow < 0) tabsRow = E.tabs.offsetHeight; return tabsRow; }
  function sheetRoom() { return root.classList.contains('sheet-open') ? parseFloat(root.style.getPropertyValue('--sheet-h')) || 0 : 0; }
  /* The room is written on the root (what scripts read) and on the two elements whose styles read it, the sheet and the
     canvas area: WebKit does not pass a changed registered custom property on to a child that only inherits it. */
  function sheetRoomSet(px) { var v = Math.round(px) + 'px'; [root, E.panel, E.main].forEach(function (n) { if (n && n.style.getPropertyValue('--sheet-h') !== v) n.style.setProperty('--sheet-h', v); }); }
  /* ---------- The canvas moves with the sheet and the panel (scene.holdTo, le-objects.js) ----------
     The scene is held before the layout changes (sheetHold, panelHold); canvasTo then moves and scales the held frame by
     transform to where the page will be at rest, over the motion's own time and curve, and the hold is let go when the
     motion ends (the view it went to is set and drawn once). The page rests where a fit puts it (fitViewFor, the same sums
     as fit()), so the fit after is no change. No fit may run while it moves (it would draw the held frame again under its
     transform): S.autoFit is off for that time and comes back when it lets go (canvasLet). A scene without holdTo keeps the
     plain hold and the glide. */
  var CM = { moving: false, fit: false, held: false, t: 0 };
  function canvasMoves() { return !!scene && typeof scene.holdTo === 'function' && typeof scene.hold === 'function'; }
  function canvasTo(to, ms, ease) {
    if (!canvasMoves() || !to) return false;
    if (!CM.moving) { CM.moving = true; CM.fit = !!S.autoFit; }
    S.autoFit = false;
    try { scene.holdTo(to, ms, ease); return true; } catch (e) { canvasLet(); return false; }
  }
  /* Let go of the hold. After a move to a fitted view that view is set as a fit (S.fitting: the zoom it reports is not the
     person's own, so the page stays fitted and no Fit button comes up). */
  function canvasRelease() {
    var fitted = !!CM && CM.moving && CM.fit;
    canvasLet();   /* first: what the zoom report repaints (the Fit button) sees a fitted page */
    if (fitted) S.fitting = true;
    try { if (scene.hold) scene.hold(false); } finally { if (fitted) S.fitting = false; }
  }
  /* A press while the canvas frame moves (scene.holdTo): the move ends where the person sees the page, as glideStop does for
     the glide, so the press lands on what is under the pointer and a drag measures from there. The hold is let go now (the
     view is the one on screen this frame); a fitted page is fitted again, with a glide, once the press is over. */
  function canvasStop() {
    if (!CM || !CM.moving || !scene.view || !scene.setView) return;
    var cv = E.sceneEl.querySelector('canvas.le-view'), v = scene.view(), now = null;
    try {
      var host = E.sceneEl.getBoundingClientRect(), r = cv.getBoundingClientRect(), k = cv.offsetWidth ? r.width / cv.offsetWidth : 1;
      if (k > 0 && isFinite(k)) now = scene.shownView ? scene.shownView() : { zoom: v.zoom * k, panX: r.left + k * v.panX - host.left, panY: r.top + k * v.panY - host.top };
    } catch (e) { now = null; }
    var fitted = CM.fit;
    clearTimeout(CM.t); CM.t = 0; CM.held = false;
    if (sheetHeld) { clearTimeout(sheetHeld); sheetHeld = 0; }
    S.fitting = true;
    try { scene.hold(false); if (now) scene.setView(now.zoom, now.panX, now.panY); } finally { S.fitting = false; }
    canvasLet();
    if (fitted && !isPhone()) window.addEventListener('pointerup', function done() {
      window.removeEventListener('pointerup', done, true);
      setTimeout(function () { if (!S.autoFit || S.pointer) return; glideMark(); if (GLIDE) glideFit(); }, 0);
    }, true);
  }
  function canvasLet() {
    if (!CM || !CM.moving) return;
    CM.moving = false;
    if (CM.fit) S.autoFit = true;
  }
  /* the view fit() gives for a box of cw x ch (keep the two the same) */
  function fitViewFor(cw, ch) {
    var d = scene._doc || null;
    if (!d || !(cw > 8) || !(ch > 8)) return null;
    var pad = isPhone() ? 24 : Math.max(16, Math.min(48, cw * 0.04));
    var top = pad, bottom = pad;
    if (E.bar && !E.bar.hidden && E.bar.offsetHeight) {
      if (isPhone()) top = Math.max(top, E.bar.offsetHeight + 16);
      else bottom = Math.max(bottom, E.bar.offsetHeight + 28);
    }
    if (MODE.bar && !MODE.bar.hidden && MODE.bar.offsetHeight) top = Math.max(top, MODE.bar.offsetTop + MODE.bar.offsetHeight + 12);
    var aw = Math.max(8, cw - pad * 2), ah = Math.max(8, ch - top - bottom);
    var z = clamp(Math.min(aw / d.width, ah / d.height), 0.05, 8);
    return { zoom: z, panX: pad + (aw - d.width * z) / 2, panY: top + (ah - d.height * z) / 2 };
  }
  function canvasTarget(cw, ch) { return ((CM.moving ? CM.fit : S.autoFit) && fitViewFor(cw, ch)) || { width: cw, height: ch }; }
  /* phone: the sheet settles at px; the canvas area will be shorter (or taller) by what the sheet keeps more (or less) */
  function sheetCanvasTo(px, ms, ease) {
    if (!sheetHeld || !canvasMoves() || !S.project) return;
    var el = E.sceneEl, t = sheetTabsH();
    var grow = Math.max(t, root.classList.contains('sheet-open') ? px : 0) - Math.max(t, sheetRoom());
    /* the sheet going to its peek over a selection: holdView keeps what was tapped where it is, with the plain hold */
    if (S.sheet === 'peek' && scene.selection && scene.selection().length) return;
    canvasTo(canvasTarget(el.clientWidth, Math.max(1, el.clientHeight - grow)), ms, ease);
  }
  function sheetOn() { return !!sheetDrv && isPhone(); }
  function setSheet(px, animate, opt) {
    if (!sheetOn()) { root.classList.toggle('sheet-drag', !animate); sheetRoomSet(px); return; }
    root.classList.toggle('sheet-drag', !animate);
    sheetHold();
    if (animate) { sheetDrv.snap(px, opt || {}); sheetStill(); } else sheetDrv.follow(px);
  }
  /* Asked to go where it already is, the driver starts no motion and reports no rest: the canvas is let go now (it was
     held for 1.5 s after every change of panel at the same sheet size, showing nothing that was done meanwhile). */
  function sheetStill() { if (sheetDrv && !sheetDrv.moving()) { sheetFree(); pmRested(); } }
  function openSheet(name, opt) {
    if (typeof name === 'number') name = name ? 'full' : 'half';
    if (SNAPS.indexOf(name) < 0) name = 'half';
    S.sheet = name;
    S.sheetAt = Date.now();
    panelSettleSoon(PM_REST);
    root.classList.add('sheet-open');
    root.setAttribute('data-sheet', name);
    setSheet(sheetSnaps()[name], true, opt);
    if (sheetOn()) return;
    refitSoon(320);
    setTimeout(placeToast, 330);
  }
  /* done: with the driver the sheet slides out first, then done() hides the panel (hidePanelFrame). */
  function closeSheet(done) {
    if (sheetOn() && !E.panel.hidden && root.classList.contains('sheet-open')) sheetHold();   /* held before the page gets its room back */
    root.classList.remove('sheet-open', 'sheet-drag');
    root.removeAttribute('data-sheet');
    if (sheetDrv && root.style.getPropertyValue('--sheet-h') && (isPhone() || parseFloat(root.style.getPropertyValue('--sheet-h')) > 0)) {
      if (isPhone() && !E.panel.hidden) { sheetHold(); sheetDrv.snap(0, { done: done, velocity: S.sheetFlick || 0 }); sheetStill(); return; }   /* flicked shut: at the finger's speed */
      sheetDrv.jump(0);
      sheetRoomSet(0);
      sheetFree();
      if (done) done();
      return;
    }
    sheetRoomSet(0);
    sheetFree();
    if (done) done();
    setTimeout(placeToast, 330);
  }
  /* Panels and modules: ctx.sheet('peek' | 'half' | 'full') moves the phone sheet; ctx.sheet() reads it. No-op on desktop. */
  function sheet(name) {
    if (name && isPhone() && S.panel) openSheet(name);
    return isPhone() && S.panel ? S.sheet : null;
  }
  function peekSheet() { if (isPhone() && S.panel && S.sheet !== 'peek' && !(S.panelSpec && S.panelSpec.keepSheet)) openSheet('peek'); }
  /* Dragging the sheet (LE.motion.grab, le-motion.js): from the grip and the header always; from the content by the iOS and
     Android sheet rules (below full, a drag up raises the sheet before the content scrolls; a drag down moves it once the
     content is at its top). Peek, half and full; a hard flick down closes it. Without le-motion.js the grip and the header
     drag it as before (the content scrolls). */
  (function bindSheet() {
    E.grip.setAttribute('role', 'button');
    E.grip.setAttribute('tabindex', '-1');
    E.grip.setAttribute('aria-label', 'Resize panel');
    function step() { openSheet(S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'half'); }
    if (LE.motion && LE.motion.grab) {
      sheetGrab = LE.motion.grab({
        sheet: sheetDrv, handles: [E.grip, E.panelHead], host: E.panel, body: E.panelBody,
        on: function () { return isPhone() && !!S.panel && !S.scrub && !S.panelDrag && root.classList.contains('sheet-open'); },
        sizes: sheetSnaps,
        at: function () { return S.sheet; },
        /* (with the driver the box can be taller than what shows; the tallest size is read once per drag, not per move) */
        shown: function () { return sheetOn() ? sheetDrv.visible() : E.panel.offsetHeight; },
        begin: function (s) { S.sheetMax = s.full; panelSettleSoon(PM_REST); },
        follow: function (px) {
          /* past the tallest size it slows down (friction), it does not hit a wall (the driver does that itself) */
          var max = S.sheetMax || sheetSnaps().full;
          if (px > max && !sheetOn()) px = max + Math.sqrt(px - max) * 4;
          setSheet(Math.max(40, px), false);
        },
        go: function (name, fl) { openSheet(name, fl); },
        close: function (fl) { S.sheetFlick = fl.velocity || 0; closePanel(); S.sheetFlick = 0; },
        tap: step
      });
      /* A long list that opens inside the sheet (LE.lab.fontPicker in Text effects): the sheet goes to full while it is open,
         and back to where it was when it closes. */
      var back = null;
      E.panelBody.addEventListener('sx-lab-expand', function (e) {
        if (!isPhone() || !S.panel) return;
        if (e.detail && e.detail.open) { if (S.sheet !== 'full') { back = S.sheet; openSheet('full'); } }
        else if (back) { var b = back; back = null; if (S.sheet === 'full') openSheet(b); }
      });
      return;
    }
    /* Without le-motion.js (the file did not arrive): the grip and the header drag the sheet as they always did. */
    var start = null;
    /* The finger's speed when it lets go: px per ms (down is positive) over the last 60 to 80 ms of moves, from a short ring of
       samples, so one late or doubled move event does not decide it. A finger that stopped before letting go has no flick. */
    var FLICK_WIN = 80, FLICK_STALE = 100;
    function stamp(e) { return e.timeStamp > 0 ? e.timeStamp : (window.performance ? performance.now() : Date.now()); }
    function sample(e) {
      var ring = start.ring, t = stamp(e);
      ring.push({ y: e.clientY, t: t });
      while (ring.length > 2 && t - ring[0].t > FLICK_WIN * 2) ring.shift();
    }
    function speed(ring, now) {
      var last = ring[ring.length - 1];
      if (!last || now - last.t > FLICK_STALE) return 0;
      var i = ring.length - 1;
      while (i > 0 && last.t - ring[i - 1].t <= FLICK_WIN) i--;
      if (last.t - ring[i].t < 16 && i > 0 && last.t - ring[i - 1].t <= FLICK_WIN * 2) i--;   /* sparse moves: one more sample */
      var dt = last.t - ring[i].t;
      return dt >= 8 ? (last.y - ring[i].y) / dt : 0;
    }
    function down(e) {
      if (start && e.isPrimary && e.pointerId !== start.id) start = null;   /* a new first finger: the old drag lost its end */
      if (!isPhone() || !S.panel || start) return;   /* one finger: a second touch never takes over the drag */
      if (e.target.closest('button, input, select, a')) return;
      /* (with the driver the box can be taller than what shows; the tallest size is read once per drag, not per move) */
      start = { y: e.clientY, h: sheetOn() ? sheetDrv.visible() : E.panel.offsetHeight, id: e.pointerId, ring: [], max: sheetSnaps().full };
      sample(e);
      S.sheetMax = start.max;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function move(e) {
      if (!start || e.pointerId !== start.id) return;
      sample(e);
      var max = start.max, hgt = start.h - (e.clientY - start.y);
      /* past the tallest size it slows down (friction), it does not hit a wall (the driver does that itself) */
      if (hgt > max && !sheetOn()) hgt = max + Math.sqrt(hgt - max) * 4;
      setSheet(Math.max(40, hgt), false);
    }
    function up(e) {
      if (!start || e.pointerId !== start.id) return;
      try { if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
      var hgt = start.h - (e.clientY - start.y);
      var moved = Math.abs(e.clientY - start.y);
      if (e.type === 'pointerup' && e.clientY !== start.ring[start.ring.length - 1].y) sample(e);
      var v = e.type === 'pointerup' ? speed(start.ring, stamp(e)) : 0;   /* px per ms, down is positive */
      start = null;
      var snaps = sheetSnaps();
      var fl = { velocity: v };   /* the settle carries on at the finger's speed */
      if (moved < 6) { openSheet(S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'half'); return; }
      var order = SNAPS.slice().sort(function (a, b) { return snaps[a] - snaps[b]; });
      /* a hard flick down closes from any height, in one go (it slides out at the finger's speed) */
      if (v > 0.8) { S.sheetFlick = v; closePanel(); S.sheetFlick = 0; return; }
      if (Math.abs(v) > 0.45) {
        /* a flick: down, on to the next size below where the finger let go (below the smallest, it closes); up, to full */
        if (v > 0) {
          var below = order.filter(function (n) { return snaps[n] < hgt - 4; });
          if (!below.length) { S.sheetFlick = v; closePanel(); S.sheetFlick = 0; return; }
          openSheet(below[below.length - 1], fl);
        } else openSheet('full', fl);
        return;
      }
      if (hgt < snaps.peek * 0.7) { closePanel(); return; }
      var best = order[0];
      SNAPS.forEach(function (n) { if (Math.abs(hgt - snaps[n]) < Math.abs(hgt - snaps[best])) best = n; });
      openSheet(best, fl);
    }
    [E.grip, E.panelHead].forEach(function (n) {
      n.addEventListener('pointerdown', down);
      n.addEventListener('pointermove', move);
      n.addEventListener('pointerup', up);
      n.addEventListener('pointercancel', up);
    });
  })();
  /* A sheet that sizes itself (a popover sheet, a dialog that rises from the bottom): it rests at its own height (its content,
     up to the cap in studio.css), a smaller peek when that is tall, and the full screen when its content is taller.
     driveSheet(el, { handle, close }) binds it once (el is reused: call it again on every opening to start at its own height);
     handle(target) says whether a press is on its grip or header; close(done) closes it. */
  function driveSheet(el, o) {
    if (LE.motion && LE.motion.drive) return LE.motion.drive(el, o);
    el._snap = 'half'; el.style.height = ''; el.style.maxHeight = '';   /* without le-motion.js its Close still closes */
  }
  /* Phone sheets made from a popover (the Menu, colour and option sheets): a grab handle and a Close button; they move as
     driveSheet says. */
  function bindPopSheet(p) {
    if (!p.classList.contains('is-sheet') || p.querySelector(':scope > .sx-pop-grip')) return;
    var grip = h('<div class="sx-pop-grip"><i aria-hidden="true"></i>' + (p.querySelector('.sx-pop-x') ? '' : '<button type="button" class="sx-pop-gx" aria-label="Close" title="Close">' + ic('x') + '<span>Close</span></button>') + '</div>');
    p.insertBefore(grip, p.firstChild);
    var gx = grip.querySelector('.sx-pop-gx');
    if (gx) gx.onclick = function () { closePop(); };
    driveSheet(p, {
      handle: function (t) { return !!(t.closest && t.closest('.sx-pop-grip, .sx-pop-head')); },
      on: function () { return p.classList.contains('is-sheet'); },
      close: function () { closePop(); }
    });
  }
  /* Dragging a slider in the sheet: the sheet shrinks to that slider (it stays under the finger) and the canvas gets the room. */
  (function bindScrub() {
    var st = null;
    function end() {
      if (!st) return;
      var s0 = st;
      st = null;
      S.scrub = false;
      s0.row.classList.remove('is-scrub');
      root.classList.remove('is-scrubbing');
      if (S.panel && isPhone()) { if (sheetOn()) { root.classList.remove('sheet-drag'); S.sheet = s0.snap; root.setAttribute('data-sheet', s0.snap); sheetDrv.jump(sheetSnaps()[s0.snap]); } else openSheet(s0.snap); E.panelBody.scrollTop = s0.scroll; }
    }
    E.panelBody.addEventListener('pointerdown', function (e) {
      var inp = e.target.closest && e.target.closest('input[type="range"]');
      if (!inp || !isPhone() || !S.panel || !root.classList.contains('sheet-open') || e.pointerType === 'mouse') return;
      var row = inp.closest('.sx-slider') || inp.parentElement || inp;
      var r0 = row.getBoundingClientRect();
      var pr = E.panel.getBoundingClientRect();
      if (r0.top - pr.top < 40) return;
      st = { snap: S.sheet, scroll: E.panelBody.scrollTop, row: row };
      S.scrub = true;
      row.classList.add('is-scrub');
      root.classList.add('is-scrubbing');
      if (sheetOn()) { root.classList.add('sheet-drag'); sheetDrv.jump(Math.round(pr.bottom - r0.top + 10)); }   /* here the box itself shrinks, at once */
      else setSheet(Math.round(pr.bottom - r0.top + 10), false);
      var r1 = row.getBoundingClientRect();
      E.panelBody.scrollTop += r1.top - r0.top;
      refitSoon(30);
    });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    /* The lift that ends it can be lost on a phone (lostTouch below): it never stays shrunk under a finger that has gone. */
    lostTouch(function () { return !!st; }, end);
  })();
  var refitSoon = function (ms) {
    clearTimeout(refitSoon.t);
    refitSoon.t = setTimeout(function () { if (S.autoFit && !holdView()) fit(); placeMini(); placeToast(); }, ms || 60);
  };
  /* Phone: what the person just tapped stays under their finger. When the stage gets shorter with something selected (the
     sheet rising to its peek), the page keeps its size and place while the selection is still in view, and slides up only
     as far as needed when it would be covered. Fitting again moved the page about 75 px, so a second tap (to type, or on
     the next thing) landed on another layer. A taller stage, a half or full sheet, or nothing selected fit as before. */
  function holdView() {
    var hgt = E.sceneEl.clientHeight, prev = S.stageH || hgt;
    S.stageH = hgt;
    if (!isPhone() || !S.project || S.editing || hgt > prev || (S.panel && S.sheet !== 'peek') || !scene.selection || !scene.selection().length) return (S.held = false);
    if (hgt === prev) return !!S.held;
    var st = E.sceneEl.getBoundingClientRect(), top = Infinity, bottom = -Infinity, m = 12;
    scene.selection().forEach(function (id) { var r = scene.screenRect && scene.screenRect(id); if (r && r.height) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); } });
    if (top === Infinity) return (S.held = false);
    var dy = Math.min(0, st.bottom - m - bottom);
    if (top + dy < st.top + m) return (S.held = false);   /* too tall to keep whole above the sheet: fit as before */
    if (dy) { var v = scene.view(); S.fitting = true; scene.setView(v.zoom, v.panX, v.panY + dy); S.fitting = false; }
    return (S.held = true);
  }

  /* ---------- Toolbar (spec §8) ----------
     The top toolbar holds PROPERTIES of the selection only; object actions (Duplicate, Delete, Lock, Order, Copy style) live in
     the on-canvas mini bar, its More menu and right-click, so no command appears twice. Every button carries a priority
     (data-pri: 0 never hides, 1 always shown with its label, 2 common, 3 first to go). When the row does not fit, priority 3
     moves into More, then priority 2, and only then do priority-1 buttons drop their labels, one at a time from the right.
     Measured, never a hidden scrollbar. On a phone there is no mini bar: the toolbar's More also holds the object actions. */
  function tb(cmd, icon, label, o) {
    o = o || {};
    var txt = o.text !== false && (o.text || o.label) ? (o.text === true ? label : (o.text || label)) : (isPhone() && o.short ? o.short : '');
    return '<button type="button" class="sx-tb' + (txt ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" data-pri="' + (o.pri == null ? 2 : o.pri) + '" aria-label="' + esc(o.aria || label) + '" title="' + esc(o.title || label) + '"' + (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (o.disabled ? ' disabled' : '') + (o.hidden ? ' hidden' : '') + (o.popup ? ' aria-haspopup="' + o.popup + '" aria-expanded="false"' : '') + '>' + (icon ? ic(icon) : '') + (txt ? '<span>' + esc(txt) + '</span>' : '') + '</button>';
  }
  function swatch(cmd, value, label, pri, short) {
    var lb = isPhone() && short ? '<span>' + esc(short) + '</span>' : '';
    return '<button type="button" class="sx-tb sx-tb-swatch' + (lb ? ' has-text' : '') + '" data-cmd="' + cmd + '" data-pri="' + (pri == null ? 1 : pri) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '" aria-haspopup="dialog"><i style="background:' + esc(cssFill(value)) + '"></i>' + lb + '</button>';
  }
  /* Border: its button carries a ring in the border's colour (none when there is no border), redrawn with the toolbar. */
  function strokeBtn(l) {
    var st = l && l.stroke && l.stroke.width ? l.stroke : null;
    var o = { text: true, pri: 1, popup: 'dialog', aria: st ? 'Border colour ' + st.color : 'Border: none' };
    if (!st) return tb('stroke', 'frame', 'Border', o);
    return tb('stroke', null, 'Border', o).replace('<span>', '<i class="sx-tb-ring" aria-hidden="true" style="--ring:' + esc(cssFill(st.color)) + '"></i><span>');
  }
  var SEP = '<span class="sx-tb-sep" aria-hidden="true"></span>';
  /* The tail every object toolbar shares: Position (a popover), then More. */
  function common() {
    return SEP + tb('position', 'position', 'Position', { text: true, pri: 2, popup: 'dialog' }) + moreBtn();
  }
  /* Buttons from feature hooks get a default priority unless they set their own data-pri. */
  function withPri(html, pri) { return String(html || '').replace(/<button(?![^>]*data-pri)/g, '<button data-pri="' + pri + '"'); }
  /* Desktop: the toolbar's More (tbMore) lists what did not fit plus the selection's rarer properties. Phone: "more", which
     adds the object actions (there is no mini bar). Either way it is always shown for a selection. */
  function moreBtn() { return isPhone() ? tb('more', 'more', 'More options', { pri: 0, cls: 'sx-tb-more', popup: 'menu', short: 'More' }) : tb('tbMore', 'more', 'More', { text: true, pri: 0, cls: 'sx-tb-more', popup: 'menu' }); }
  function renderToolbar() {
    if (E.tool.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    var ids = sel();
    var html = '';
    var kind = 'page';
    var ph = isPhone();
    if (S.preview && S.preview.type === 'size') kind = 'preview';
    else if (S.tool === 'crop') kind = 'crop';
    else if (/^(pen|marker|highlighter|eraser)$/.test(S.tool)) kind = 'draw';
    else if (ids.length > 1) kind = 'multi';
    else if (ids.length === 1) { var l0 = L(ids[0]); kind = l0 ? l0.type : 'page'; }
    var l = ids.length === 1 ? L(ids[0]) : null;
    if (kind === 'crop') {
      html = '<span class="sx-tb-label" data-pri="3">' + ic('crop') + 'Crop</span>' +
        [['free', 'Free'], ['1', '1:1'], ['0.8', '4:5'], ['1.5', '3:2'], ['1.7778', '16:9'], ['0.5625', '9:16']].map(function (r, i) { return tb('ratio:' + r[0], null, r[1], { text: true, cls: 'sx-tb-chip', pri: i < 3 ? 2 : 3 }); }).join('') +
        SEP + tb('cropReset', 'reset', 'Reset crop', { text: true, pri: 3 });   /* Done and Cancel are on the mode bar */
    } else if (kind === 'draw') {
      var d = S.draw;
      html = [['pen', 'Pen', 'pen'], ['marker', 'Marker', 'marker'], ['highlighter', 'Highlighter', 'highlighter'], ['eraser', 'Eraser', 'eraser']].map(function (m) {
        return tb('drawMode:' + m[0], m[2], m[1], { text: true, pressed: S.tool === m[0], pri: m[0] === 'pen' || m[0] === 'eraser' ? 1 : 2 });
      }).join('') + SEP + swatch('drawColor', d.color, 'Pen color', 1, 'Colour');   /* Done is on the mode bar */
    } else if (kind === 'preview') {
      html = '<span class="sx-tb-label">' + ic('resize') + 'Previewing size</span>';
    } else if (kind === 'image') {
      var repl = 'Replace photo';
      /* "Remove background" comes from the cut-out module's photo-tools hook; it is renamed here (spec §5.6). */
      var cut = withPri(fire('photo-tools', l) || '', 1).replace('<span>Remove BG</span>', '<span>Remove background</span>');
      /* phone: every button is labelled. The accessible name starts with the visible label (WCAG 2.5.3, label in name). */
      if (ph && cut && cut.indexOf('<span>') < 0) {
        var had = /aria-label="[^"]*options/i.test(cut);   /* this photo has its background removed already */
        cut = cut.replace('</button>', had ? '<span>Cut-out</span></button>' : '<span class="sx-tb-2">Remove background</span></button>').replace('class="sx-tb', 'class="sx-tb has-text')
          .replace(/aria-label="([^"]*)"/, 'aria-label="' + (had ? 'Cut-out options' : 'Remove background (Beta)') + '"');
      }
      html = tb('editPhoto', 'adjust', 'Edit photo', { text: ph ? 'Edit' : true, pri: 1 }) + cut + tb('crop', 'crop', 'Crop', { text: true, pri: 1 }) +
        tb('filters', 'filters', 'Filters', { text: true, pri: 2 }) + SEP + tb('replace', 'replace', repl, { text: ph ? 'Replace' : repl, cls: (l && l.slot) ? 'is-primary' : '', pri: (l && l.slot) ? 1 : 2 }) +
        tb('flipMenu', 'flip', 'Flip', { text: true, pri: 3, popup: 'menu' }) + common();
    } else if (kind === 'text') {
      var fam = l.font || 'Plus Jakarta Sans';
      /* Done while typing: phones, and touch tablets (with the on-screen keyboard up there is no Esc and no obvious way out) */
      html = (S.editing && (ph || (isTablet() && coarse())) ? tb('textDone', 'check', 'Done', { text: true, cls: 'is-primary', pri: 0 }) : '') +
        '<button type="button" class="sx-tb sx-tb-font' + (ph ? ' has-text' : '') + '" data-cmd="font" data-pri="1" aria-label="Font: ' + esc(fam) + '" title="Font"><span style="font-family:' + esc(fontCss(fam)) + '">' + esc(ph ? 'Aa' : fam) + '</span>' + ic('chev') + (ph ? '<small>Font</small>' : '') + '</button>' +
        '<span class="sx-tb-size" data-pri="1"><button type="button" class="sx-tb" data-cmd="size:-" aria-label="Smaller text" title="Smaller">' + ic('minus') + '</button><input type="number" id="sx-fsize" min="4" max="2000" value="' + Math.round(l.size) + '" aria-label="Font size"><button type="button" class="sx-tb" data-cmd="size:+" aria-label="Bigger text" title="Bigger">' + ic('plus') + '</button></span>' +
        swatch('textColor', l.fill || l.color, 'Text colour', 1, 'Colour') + SEP +
        tb('bold', 'bold', 'Bold (Ctrl+B)', { pressed: (l.weight || 400) >= 600, pri: 1, short: 'Bold' }) + tb('italic', 'italic', 'Italic (Ctrl+I)', { pressed: !!l.italic, pri: 3, short: 'Italic' }) +
        tb('underline', 'underline', 'Underline (Ctrl+U)', { pressed: !!l.underline, pri: 3, short: 'Underline' }) + tb('strike', 'strike', 'Strikethrough', { pressed: !!l.strike, pri: 3, short: 'Strike' }) +
        tb('align', l.align === 'center' ? 'alignC' : l.align === 'right' ? 'alignR' : 'alignL', 'Alignment', { pri: 2, short: 'Align' }) + tb('list', 'list', 'Bulleted list', { pri: 3, short: 'List' }) + tb('spacing', 'spacing', 'Spacing', { text: true, pri: 2, popup: 'dialog' }) + SEP +
        tb('effects', 'sparkle', 'Effects', { text: true, pri: 1 }) + common();
    } else if (kind === 'shape') {
      /* corners for boxes (a rectangle becomes a rounded one), transparency inline when there is room (round 4 quick bar) */
      var boxy = l.shape === 'rect' || l.shape === 'rounded-rect';
      html = swatch('fill', l.fill, 'Fill color', 1, 'Fill') + strokeBtn(l) +
        (boxy ? tb('corners', 'corner', 'Corner radius', { text: 'Corners', pri: 2, popup: 'dialog' }) : '') +
        tb('opacity', 'opacity', 'Transparency', { pri: 3, popup: 'dialog', short: 'Opacity' }) +
        tb('edit', 'adjust', 'Edit shape', { text: true, pri: 2 }) + tb('effects', 'sparkle', 'Effects', { text: true, pri: 2 }) + common();
    } else if (kind === 'svg') {
      var tint = /^(lucide|phosphor):/.test(l.assetId || '') || (!l.assetId && l.color);
      var wi = /^withicons:/.test(l.assetId || '');
      var qr = /^qr:/.test(l.assetId || '');
      var xm = /^xmas:/.test(l.assetId || '');   /* Christmas & winter elements recolour by role (le-studio-xmas.js) */
      html = (wi ? tb('iconColors', 'palette', 'Colours', { text: true, pri: 1 }) + tb('swapStyle', 'swap', 'Icon style', { text: true, pri: 2 }) : qr ? tb('editQr', 'qr', 'Edit QR code', { text: 'Edit QR', pri: 1 }) : xm ? tb('xmasColors', 'palette', 'Colours', { text: true, pri: 1 }) : tint ? swatch('svgColor', l.color || '#17131F', 'Icon color', 1, 'Colour') + (/^(lucide|phosphor|ph):/.test(l.assetId || '') ? tb('swapStyle', 'swap', 'Icon style', { text: true, pri: 2 }) : '') : tb('tintSticker', 'palette', 'Tint', { text: true, pri: 1 })) +
        (qr ? '' : tb('edit', 'adjust', 'Edit', { text: true, pri: 1 })) + tb('effects', 'sparkle', 'Effects', { text: true, pri: 2 }) + common();
    } else if (kind === 'path') {
      html = swatch('pathColor', l.color, 'Ink color', 1, 'Colour') + tb('edit', 'adjust', 'Edit drawing', { text: true, pri: 1 }) + common();
    } else if (kind === 'group') {
      html = tb('ungroup', 'ungroup', 'Ungroup (Ctrl+Shift+G)', { text: 'Ungroup', pri: 1 }) + tb('alignMenu', 'alC', 'Align to page', { text: 'Align', pri: 2, popup: 'menu' }) + tb('effects', 'sparkle', 'Effects', { text: true, pri: 2 }) + common();
    } else if (kind === 'multi') {
      var allIcons = sel().every(function (id) { var x = L(id); return x && x.type === 'svg' && /^(withicons|lucide|phosphor|ph):/.test(x.assetId || ''); });
      /* Several shapes: one fill and one border for all of them, showing the first one's. */
      var shapes0 = ids.map(L).filter(function (x) { return x && x.type === 'shape'; });
      var allShapes = shapes0.length === ids.length;
      html = (allShapes ? swatch('fill', shapes0[0].fill, 'Fill color of these shapes', 1, 'Fill') + strokeBtn(shapes0[0]) : '') +
        (allIcons ? tb('swapStyle', 'swap', 'Icon style of these icons', { text: 'Icon style', pri: 2 }) : '') + tb('group', 'group', 'Group (Ctrl+G)', { text: 'Group', pri: 1 }) + tb('alignMenu', 'alC', 'Align', { text: true, pri: 1, popup: 'menu' }) +
        (ids.length > 2 ? tb('dist:h', 'distH', 'Space evenly', { text: true, pri: 2 }) : '') + common();
    } else {
      var bg = doc().background || {};
      /* Nothing selected: page actions (spec §5.2). Adding things lives in the rail, not here. */
      var pic = pagePhoto();
      html = S.project ? (pic ? tb('editPagePhoto', 'adjust', 'Edit photo', { text: true, pri: 1 }) : '') + tb('resize', 'resize', 'Resize', { text: true, pri: 1 }) + swatch('pageBg', bg.type === 'gradient' ? { type: 'gradient', kind: bg.kind, colors: bg.colors, angle: bg.angle } : (bg.color || '#ffffff'), 'Background color', 1, 'Background') + (fire('toolbar', 'page') || '') +
        (bgRemovable() && !ph ? tb('bgRemove', 'trash', 'Remove background', { text: true, pri: 2 }) : '') + SEP +
        tb('replaceAll', 'palette', ph ? 'Colours and fonts: change them everywhere' : 'Swap colours & fonts', { text: ph ? 'Colours' : true, pri: 2 }) + tb('pagesPanel', 'pages', 'Pages', { text: true, pri: 2 }) + '<span class="sx-grow"></span>' +
        tb('tbMore', 'more', 'More', { text: !ph, short: 'More', pri: 0, hidden: true, popup: 'menu' }) : '';
    }
    /* Plain names for buttons other modules add (spec §5.6). */
    html += fireAll('toolbar-add', kind, l).replace('>Make field<', '>Make it fillable<').replace('<span>Redact</span>', '<span>Hide parts</span>');
    var custom = fire('toolbar', kind, l);
    /* 'toolbar-keep': chips that stay on a toolbar a module draws itself (Back to background, le-studio-bgkeep.js). */
    if (typeof custom === 'string') html = custom + fireAll('toolbar-keep', kind, l) + (/data-cmd="(tbMore|more)"/.test(custom) ? '' : tb('tbMore', 'more', 'More', { pri: 0, hidden: true, popup: 'menu' }));
    /* Same toolbar as before (an autosave, a re-select): leave the DOM alone so keyboard focus and hover stay put. */
    if (html === S.tbHtml && kind === E.tool.getAttribute('data-kind') && E.tool.childElementCount) { fitToolbar(); return; }
    var act = document.activeElement;
    var focusCmd = act && E.tool.contains(act) ? (act.getAttribute('data-cmd') || '') : null;
    S.tbHtml = html;
    E.tool.innerHTML = html;
    E.tool.setAttribute('data-kind', kind);
    var fs = byId('sx-fsize');
    if (fs) fs.addEventListener('change', function () { var v = clamp(Number(fs.value) || 12, 4, 2000); patch(sel(), { size: v }, gesture()); var kept = one(); fs.value = Math.round(kept && kept.size ? kept.size : v); });
    fitToolbar();
    if (focusCmd != null) {
      var twin = focusCmd && E.tool.querySelector('[data-cmd="' + focusCmd + '"]:not([hidden])');
      if (!twin || twin.offsetParent === null) twin = E.tool.querySelector('[data-cmd="more"]:not([hidden]), [data-cmd="tbMore"]:not([hidden])') || E.tool.querySelector('button:not([hidden])');
      if (twin) try { twin.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  /* Speed plan S2. Fitting used to ask the browser "does it overflow?" after every single hide: one full layout per item,
     on every change of the design. Now: (1) the same buttons in the same room are not fitted again; (2) the widths are
     read in one pass and what goes into More is worked out by arithmetic, then written once. The measured loops stay as
     the check when the sums come within 2 px of the edge, and as the fallback when the row does not add up. */
  function tbFitKey(t) {
    var cs = getComputedStyle(t), de = document.documentElement;
    return [t.clientWidth, cs.paddingLeft, cs.paddingRight, root.className, de.getAttribute('data-skin'), de.getAttribute('data-theme')].join('|');
  }
  function fitToolbar() {
    var t = E.tool;
    if (root.classList.contains('is-start')) { S.tbOverflow = []; S.tbFit = null; S.fitDue = true; return; }   /* hidden under the start screen (see fitRail) */
    if (!t.offsetParent) { S.tbOverflow = []; S.tbFit = null; return; }
    var f = S.tbFit, key = tbFitKey(t);
    if (f && f.key === key && f.html === S.tbHtml && f.first === t.firstElementChild && f.n === t.childElementCount) return;
    S.tbOverflow = [];
    var items = [].slice.call(t.querySelectorAll(':scope > [data-pri], :scope > button'));
    /* (3) the same buttons with another colour on a swatch (a gradient tapped, a fill dragged): the last answer holds. */
    var sig = String(S.tbHtml || '').replace(/ style="[^"]*"/g, '');
    if (f && f.key === key && f.sig === sig && f.st && f.st.length === t.childElementCount) {
      t.classList.toggle('is-tight', f.tight);
      f.st.forEach(function (x, i) { var n = t.children[i]; n.hidden = x[0]; n.classList.toggle('is-bare', x[1]); if (x[2]) S.tbOverflow.push(n); });
      f.html = S.tbHtml; f.first = t.firstElementChild; f.n = t.childElementCount;
      return;
    }
    var more = t.querySelector(':scope > [data-cmd="more"], :scope > [data-cmd="tbMore"]');
    /* a page toolbar's More only appears when something overflowed; a selection's More is always there */
    var onDemand = more && more.getAttribute('data-cmd') === 'tbMore' && t.getAttribute('data-kind') === 'page';
    t.classList.remove('is-compact', 'is-tight');
    items.forEach(function (n) { n.hidden = false; n.classList.remove('is-bare'); });
    t.querySelectorAll(':scope > .sx-tb-sep').forEach(function (n) { n.hidden = false; });
    function over() { return t.scrollWidth > t.clientWidth + 1; }
    function pri(n) { return Number(n.getAttribute('data-pri') == null ? 2 : n.getAttribute('data-pri')); }
    var gone = [];
    /* Measured with More showing (it is there whenever anything has to go). */
    var m = tbMeasure(t), still;
    if (m && !m.over) {
      /* everything fits, More included: so it fits without it too */
      if (onDemand) more.hidden = true;
      still = false;
    } else if (m && onDemand && m.total - m.width(more) - m.gap <= m.room) {
      more.hidden = true;
      still = false;
    } else if (m) {
      var left = tbSolve(m, items, more, gone, pri);
      /* within 2 px of the edge the page decides, not the sums */
      still = Math.abs(left - m.room) <= 2 ? over() : left > m.room;
      if (m.tie) { gone.forEach(function (n) { n.hidden = false; }); gone = []; tbLoops(); }
      else if (still && left <= m.room) tbLoops();
    } else {
      if (onDemand) more.hidden = true;
      still = over();
      if (still) { if (more) more.hidden = false; tbLoops(); }
    }
    function tbLoops() {
      /* 1) priority 3, then 2, into More (from the right) */
      [3, 2].forEach(function (p) {
        for (var i = items.length - 1; i >= 0 && over(); i--) {
          var n = items[i];
          if (pri(n) !== p || n === more || n.hidden) continue;
          n.hidden = true;
          gone.push(n);
        }
      });
      /* bring back anything that fits again (a wide item may have gone after a narrow one) */
      gone.slice().sort(function (a, b) { return pri(a) - pri(b) || items.indexOf(a) - items.indexOf(b); }).forEach(function (n) {
        n.hidden = false;
        if (over()) n.hidden = true;
      });
      still = over();
    }
    if (still) {
      /* 2) the font button narrows before any word goes (a touch tablet with a panel open has about 440 px of toolbar) */
      t.classList.add('is-tight');
      /* 3) only then labels go, one priority-1 button at a time from the right (never all at once) */
      if (!isPhone()) {
        for (var j = items.length - 1; j >= 0 && over(); j--) {
          var b = items[j];
          if (b.hidden || b === more || !b.classList.contains('has-text') || b.classList.contains('is-primary') || b.classList.contains('sx-tb-chip')) continue;
          b.classList.add('is-bare');
        }
        if (over() && more) more.classList.add('is-bare');
      }
      /* 4) a narrow phone (320 px): words are never cut at the edge; the last buttons go into More instead */
      if (isPhone() && more) {
        for (var q = items.length - 1; q > 0 && over(); q--) {
          var pb = items[q];
          if (pb.hidden || pb === more || pb.classList.contains('is-primary')) continue;
          pb.hidden = true;
          gone.push(pb);
        }
      }
    }
    items.forEach(function (n) { if (n.hidden && n !== more && n.tagName === 'BUTTON' && n.getAttribute('data-cmd')) S.tbOverflow.push(n); });
    /* tidy separators next to hidden items */
    var vis = [].slice.call(t.children).filter(function (n) { return !n.hidden && !n.classList.contains('sx-grow'); });
    vis.forEach(function (n, i) { if (n.classList.contains('sx-tb-sep') && (i === 0 || i === vis.length - 1 || vis[i - 1].classList.contains('sx-tb-sep'))) n.hidden = true; });
    S.tbFit = { key: key, html: S.tbHtml, first: t.firstElementChild, n: t.childElementCount, sig: sig, tight: t.classList.contains('is-tight'),
      st: [].map.call(t.children, function (n) { return [n.hidden, n.classList.contains('is-bare'), S.tbOverflow.indexOf(n) >= 0]; }) };
  }
  /* One read pass over the row, More showing. Items are measured while the row overflows, so anything that can shrink is
     already at its smallest. null when the row does not add up (an item with margins of its own, a wrapped row). */
  function tbMeasure(t) {
    var more = t.querySelector(':scope > [data-cmd="more"], :scope > [data-cmd="tbMore"]');
    if (more) more.hidden = false;
    /* (a phone's stylesheet hides the separators: counting their margins made every phone toolbar look wrong, and slow) */
    var kids = [].slice.call(t.children).filter(function (n) { return !n.hidden && n.getClientRects().length; });
    if (!kids.length) return null;
    var room = t.clientWidth + 1, full = t.scrollWidth;
    if (full <= room) return { over: false };
    var cs = getComputedStyle(t), gap = parseFloat(cs.columnGap) || 0;
    var pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    var sepM = null, sum = 0, w = [];
    kids.forEach(function (n) {
      var x = n.getBoundingClientRect().width;
      if (n.classList.contains('sx-tb-sep')) {
        if (sepM == null) { var ss = getComputedStyle(n); sepM = (parseFloat(ss.marginLeft) || 0) + (parseFloat(ss.marginRight) || 0); }
        x += sepM;
      }
      w.push(x); sum += x;
    });
    /* what the row adds around its items (its padding, as this browser counts it in the scroll width) */
    var base = full - sum - gap * (kids.length - 1);
    if (!(base > -1.5 && base < pad + 1.5)) return null;
    return { over: true, kids: kids, w: w, gap: gap, room: room, total: full, shown: kids.length, width: function (n) { var i = kids.indexOf(n); return i < 0 ? null : w[i]; } };
  }
  /* The same two steps as the measured loops (priority 3 then 2 go, from the right; then whatever fits again comes back,
     most important first), on the numbers. Writes the result once; returns the width the row then needs. */
  function tbSolve(m, items, more, gone, pri) {
    var total = m.total, shown = m.shown, gap = m.gap, room = m.room;
    function hide(n) { var x = m.width(n); if (x == null) return false; total -= x + (shown > 1 ? gap : 0); shown--; return true; }
    function show(n) { total += m.width(n) + (shown > 0 ? gap : 0); shown++; }
    var out = [];
    [3, 2].forEach(function (p) {
      for (var i = items.length - 1; i >= 0 && total > room; i--) {
        var n = items[i];
        if (pri(n) !== p || n === more || out.indexOf(n) >= 0) continue;
        if (hide(n)) out.push(n);
      }
    });
    out.slice().sort(function (a, b) { return pri(a) - pri(b) || items.indexOf(a) - items.indexOf(b); }).forEach(function (n) {
      show(n);
      if (Math.abs(total - room) <= 2) m.tie = true;
      if (total > room) hide(n); else out.splice(out.indexOf(n), 1);
    });
    out.forEach(function (n) { n.hidden = true; gone.push(n); });
    return total;
  }
  var fitToolbarSoon = debounce(fitToolbar, 80);
  function overflowHtml() {
    return (S.tbOverflow || []).map(function (n) {
      var label = (n.getAttribute('aria-label') || n.textContent.trim() || n.getAttribute('title') || '').replace(/\s*\(.*\)$/, '');
      var art = n.querySelector('svg, i');
      var pressed = n.getAttribute('aria-pressed');
      return '<button type="button" data-cmd="' + esc(n.getAttribute('data-cmd')) + '" data-from-more' + (pressed ? ' aria-checked="' + pressed + '"' : '') + (n.disabled ? ' disabled' : '') + '>' + (art ? art.outerHTML.replace(/^<i /, '<i class="sx-menu-sw" ') : '') + esc(label) + (pressed === 'true' ? ic('check', 'sx-menu-on') : '') + '</button>';
    }).join('');
  }
  /* The selection's rarer properties, listed in the toolbar's More (spec §8 "More: …"). They act as if pressed on More. */
  function extrasHtml() {
    var ids = sel();
    /* the page: Remove background with its label (a phone's page toolbar has no room to name it, so it lives here) */
    if (!ids.length) return bgRemovable() && !E.tool.querySelector('[data-cmd="bgRemove"]') ? '<button type="button" data-cmd="bgRemove">' + ic('trash') + 'Remove background</button>' : '';
    var l = ids.length === 1 ? L(ids[0]) : null;
    var t = l ? l.type : 'multi';
    /* skipped when the toolbar has it (on the bar, or already listed above as overflow) */
    function it(cmd, icon, label) { return E.tool.querySelector('[data-cmd="' + cmd + '"]') ? '' : '<button type="button" data-cmd="' + cmd + '" data-from-more>' + ic(icon) + esc(label) + '</button>'; }
    var out = it('opacity', 'opacity', 'Transparency…');
    if (t === 'text') out += it('upper', 'upper', l && l.uppercase ? 'Normal case' : 'Uppercase') + (PANELS._cmds && PANELS._cmds.fields && !E.tool.querySelector('[data-cmd^="fields:"]') ? it('fields:make', 'sheet', 'Make it fillable') : '');
    /* a text behind a subject (le-studio-textfx.js): its dialog opens again from here */
    if (t === 'text' && l && scene.layers().slice(scene.layers().findIndex(function (x) { return x.id === l.id; }) + 1).some(function (x) { return x.type === 'image' && x.cutout && /^Subject \(in front/.test(x.name || ''); })) out += it('photoTextBehind', 'text', 'Edit text behind');
    if (t === 'image') out += it('photoPage:adjust', 'adjust', 'Adjust') + it('photoPage:effects', 'sparkle', 'Effects') + it('photoTextBehind', 'text', 'Text behind subject') + it('eraseObjects', 'eraser', 'Remove objects') + it('enhancePhoto', 'wand', 'Enhance photo') + it('tool:upscale', 'upscale', 'Upscale') + it('redactStart', 'shield', 'Hide parts') + it('setBg', 'background', 'Set as background') + it('resetLayer', 'reset', 'Reset edits') + it('tool:metadata', 'metadata', 'Photo details');
    if (t === 'shape' || t === 'svg' || t === 'path' || t === 'group') out += it('flipMenu', 'flip', 'Flip…');
    if (l && t !== 'image' && bgSource(l) && !l.locked) out += it('setBg', 'background', 'Set as background');
    return out;
  }
  /* Object actions: in the mini bar on desktop; in the toolbar's More on a phone or whenever the mini bar cannot show.
     Drawn from the action registry (objectActions) like every other object menu. */
  function objectActionsHtml() {
    var out = '';
    objectActions(sel()).forEach(function (g) { g.items.forEach(function (it) { if (it.obj) out += actionHtml(it); }); });
    return out;
  }
  function kbd(k) { return coarse() ? '' : '<kbd>' + k + '</kbd>'; }
  var renderToolbarSoon = debounce(function () { if (!S.pointer) renderToolbar(); }, 120);

  /* ---------- Mini bar (spec §6.16): Duplicate · Delete · Lock · More, 12 px above the selection (below it when there is
     no room). Desktop only: a phone has no mini bar. Hidden while dragging and while typing. ---------- */
  function miniShown() { return !E.mini.hidden; }
  /* A selection that fills the stage (a page-size graphic) gets the bar on top of it: from the stage's bottom edge up,
     the first spot that covers no words, so the words under the graphic can still be clicked. */
  function miniClearY(sr, x, mw, mh, ids) {
    var cx = clamp(x, 8, sr.width - mw - 8), bottom = sr.height - mh - 8;
    var words = scene.layers().filter(function (l) { return l.type === 'text' && l.visible !== false && ids.indexOf(l.id) < 0; }).map(function (l) { return scene.screenRect(l.id); }).filter(Boolean);
    for (var y = bottom; y >= 8; y -= 12) {
      var hit = words.some(function (r) { return r.left - sr.left < cx + mw && r.right - sr.left > cx && r.top - sr.top < y + mh && r.bottom - sr.top > y; });
      if (!hit) return y;
    }
    return bottom;
  }
  /* A finger's handles keep out from under this bar, and out from under a tablet's floating panel (le-objects.js keepClear). */
  function miniClear(list) { if (scene && scene.keepClear) scene.keepClear('mini', list || []); }
  function panelClear() { if (scene && scene.keepClear) scene.keepClear('panel', isTablet() && S.panel && !E.panel.hidden ? [{ x: 0, y: 0, w: E.panel.offsetWidth, h: 9999 }] : []); }
  window.addEventListener('resize', function () { setTimeout(panelClear, 0); });
  function placeMini() {
    var ids = sel();
    var m = E.mini;
    if (!ids.length || S.pointer || S.tool !== 'select' || S.editing || S.preview || !S.project || isPhone() || (coarse() && innerHeight < 480) /* a phone on its side: the toolbar's More has all of it */ || lsGet('le-studio-mini-off', false)) { m.hidden = true; miniClear(); return; }
    var rect = null;
    ids.forEach(function (id) {
      var r = scene.screenRect(id);
      if (!r) return;
      if (!rect) rect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      else { rect.left = Math.min(rect.left, r.left); rect.top = Math.min(rect.top, r.top); rect.right = Math.max(rect.right, r.right); rect.bottom = Math.max(rect.bottom, r.bottom); }
    });
    if (!rect) { m.hidden = true; miniClear(); return; }
    var l = ids.length === 1 ? L(ids[0]) : null;
    var key = ids.join(',') + (l && l.locked ? 'L' : '') + (bgSelected(ids) ? 'B' : '');
    if (m._key !== key) {
      m.innerHTML = tb('miniGrip', 'hand', 'Drag to move this bar') + tb('dup', 'copy', 'Duplicate (Ctrl+D)', { text: 'Duplicate' }) + (bgSelected(ids) ? tb('bgRemove', 'trash', 'Remove background (Del)', { cls: 'is-danger', text: 'Remove background' }) : tb('del', 'trash', 'Delete (Del)', { cls: 'is-danger', text: 'Delete' })) + tb(l && l.locked ? 'unlock' : 'lock', l && l.locked ? 'lock' : 'unlock', l && l.locked ? 'Unlock' : 'Lock', { pressed: !!(l && l.locked), text: true }) + tb('more', 'more', 'More: order, align, copy style', { popup: 'menu', text: 'More' }) + tb('miniHide', 'x', 'Hide this bar (show it again from More)');

      var grip = m.querySelector('[data-cmd="miniGrip"]');
      if (grip) grip.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        var o = S.miniShift || { x: 0, y: 0 }, sx = e.clientX, sy = e.clientY;
        function mv(ev) { S.miniShift = { x: o.x + ev.clientX - sx, y: o.y + ev.clientY - sy }; placeMini(); }
        function up() { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }
        addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
      });
      m._key = key;
      m.classList.remove('is-pop');
      void m.offsetWidth;
      m.classList.add('is-pop');
    }
    m.hidden = false;
    var sr = E.stage.getBoundingClientRect();
    var mw = m.offsetWidth || 132, mh = m.offsetHeight || 36;
    var x = (rect.left + rect.right) / 2 - sr.left - mw / 2;
    /* above the selection, clear of the rotate knob; below it when there is no room above; then beside it (right, then
       left); only a selection that fills the whole stage gets the bar on top of it, pinned to the stage's bottom edge
       (the top edge hid the rotate knob and the top handle, e.g. a photo opened on a 1280 x 720 laptop) */
    /* fingers: Turn stands above the selection and Move below it (40 px out, 44 px targets) */
    var fing = coarse(), x0 = isTablet() && S.panel && !E.panel.hidden ? E.panel.offsetWidth + 8 : 8;
    var y = rect.top - sr.top - mh - (fing ? 68 : 46);
    if (y < 8) y = rect.bottom - sr.top + (fing ? 68 : 14);
    if (y + mh > sr.height - 8) {
      var cy = clamp((rect.top + rect.bottom) / 2 - sr.top - mh / 2, 8, sr.height - mh - 8);
      if (rect.right - sr.left + 14 + mw <= sr.width - 8) { x = rect.right - sr.left + 14; y = cy; }
      else if (rect.left - sr.left - 14 - mw >= x0) { x = rect.left - sr.left - 14 - mw; y = cy; }
      else y = miniClearY(sr, x, mw, mh, ids);
    }
    if (S.miniShift) { x += S.miniShift.x; y += S.miniShift.y; }   /* moved by its grip; kept for this session */
    x = Math.round(clamp(x, Math.min(x0, sr.width - mw - 8), sr.width - mw - 8)); y = Math.round(clamp(y, 8, sr.height - mh - 8));
    m.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    miniClear(fing ? [{ x: x, y: y, w: mw, h: mh }] : []);
    var le = E.sceneEl.querySelector('.le-sel');
    if (le && S.pulseKey !== ids.join(',')) {
      S.pulseKey = ids.join(',');
      le.classList.remove('sx-pulse');
      void le.offsetWidth;
      le.classList.add('sx-pulse');
    }
  }

  /* ---------- Footer ---------- */
  function renderFoot() {
    var d = doc();
    var p = S.project;
    var pages = p ? p.pages.length : 1;
    E.foot.innerHTML =
      '<button type="button" class="sx-footbtn" data-cmd="pages" aria-label="Pages" aria-controls="sx-pages" aria-expanded="' + !!S.stripOn + '">' + ic('pages') + '<span>Page ' + ((p ? p.activePage : 0) + 1) + ' / ' + pages + '</span></button>' +
      '<button type="button" class="sx-footbtn" data-cmd="resize" aria-label="Page size, resize">' + ic('resize') + '<span id="sx-dims">' + d.width + ' × ' + d.height + ' px</span></button>' +
      '<span class="sx-grow"></span>' +
      '<button type="button" class="sx-footbtn sx-hold" data-cmd="compareHold" aria-label="Hold to compare with the original">' + ic('compare') + '<span class="sx-l-long">Hold to compare</span><span class="sx-l-short" data-l="Compare" aria-hidden="true"></span></button>' +
      '<span class="sx-grow"></span>' +
      '<button type="button" class="sx-iconbtn" data-cmd="zoomOut" aria-label="Zoom out" title="Zoom out">' + ic('minus') + '</button>' +
      '<input type="range" id="sx-zoom" min="0" max="100" step="1" aria-label="Zoom">' +
      '<button type="button" class="sx-iconbtn" data-cmd="zoomIn" aria-label="Zoom in" title="Zoom in">' + ic('plus') + '</button>' +
      '<button type="button" class="sx-footbtn sx-zoomlabel" data-cmd="zoomMenu" aria-label="Zoom presets"><span id="sx-zoomv">100%</span></button>' +
      '<button type="button" class="sx-footbtn sx-foot-tool" data-cmd="guidesMenu" aria-label="Rulers, guides, grid and snapping" title="Rulers & grid (Shift+R)" aria-pressed="' + !!(S.ov && (S.ov.rulers || S.ov.grid)) + '">' + ic('ruler') + '<span>Grid</span></button>' +
      '<button type="button" class="sx-footbtn sx-foot-tool" data-cmd="fit" aria-label="Fit to screen (Ctrl+0)" title="Fit (Ctrl+0)">' + ic('fit') + '<span>Fit</span></button>' +
      '<button type="button" class="sx-footbtn sx-foot-tool" data-cmd="layers" aria-label="Layers" title="Layers">' + ic('layers') + '<span>Layers</span></button>';
    var z = byId('sx-zoom');
    z.addEventListener('input', function () {
      var zz = Math.exp(Math.log(0.05) + (Math.log(8) - Math.log(0.05)) * Number(z.value) / 100);
      S.fitting = true; scene.zoomTo(zz); S.fitting = false; S.autoFit = false;
    });
    paintZoom();
  }
  /* Phone: the footer is hidden, so the canvas carries a page pill (more than one page) and a Fit chip (after zooming). */
  E.chips = h('<div class="sx-stage-chips" aria-label="Canvas"></div>');
  E.stage.appendChild(E.chips);
  function paintChips() {
    var p = S.project;
    var many = p && p.pages.length > 1;
    var key = (p ? p.activePage + '/' + p.pages.length : '') + (S.autoFit ? '' : 'z');
    if (E.chips._key === key) return;
    E.chips._key = key;
    E.chips.innerHTML = (many ? '<button type="button" class="sx-chipbtn" data-cmd="pages" aria-label="Pages" aria-haspopup="dialog">' + ic('pages') + '<span>' + (p.activePage + 1) + ' / ' + p.pages.length + '</span></button>' : '') +
      (p && !S.autoFit ? '<button type="button" class="sx-chipbtn" data-cmd="fit" aria-label="Fit to screen">' + ic('fit') + '<span>Fit</span></button>' : '');
    /* the selection's handles keep out from under the chips (le-objects.js, keepClear) */
    if (scene.keepClear) scene.keepClear('chips', E.chips.firstChild && E.chips.offsetWidth ? [{ right: 8, bottom: 8, w: E.chips.offsetWidth, h: E.chips.offsetHeight }] : []);
  }
  function paintZoom() {
    paintChips();
    var z = byId('sx-zoom'), v = byId('sx-zoomv');
    var zz = scene.zoom();
    if (z && document.activeElement !== z) {
      var t = (Math.log(zz) - Math.log(0.05)) / (Math.log(8) - Math.log(0.05)) * 100;
      z.value = Math.round(t);
      if (!LE.rangeFill) z.style.setProperty('--t', t + '%');   /* app.js paints it when .value is set */
    }
    if (v) v.textContent = Math.round(zz * 100) + '%';
  }

  /* ---------- Assets ---------- */
  function makeThumb(canvas, max, type) {
    var c = LE.fit(canvas, max || 240);
    return LE.toBlob(c, type || 'image/jpeg', 0.82);
  }
  /* Asset thumbnails as object URLs: bounded (least recently used revoked) and released when a design closes. */
  var urlCache = PANELS._urlCache ? PANELS._urlCache('thumbs', 160) : { m: {}, get: function (k) { return this.m[k]; }, set: function (k, v) { this.m[k] = v; return v; }, clear: function () {}, size: function () { return 0; } };
  function thumbUrl(id) {
    var hit = urlCache.get(id);
    if (hit) return Promise.resolve(hit);
    return LE.project.assetRecord(id).then(function (rec) {
      if (!rec) return '';
      return urlCache.get(id) || urlCache.set(id, URL.createObjectURL(rec.thumb || rec.blob));
    }).catch(function () { return ''; });
  }
  function releaseUrls() { if (PANELS._releaseUrls) PANELS._releaseUrls(); else urlCache.clear(); }
  function decode(blob, name) {
    return LE.load(new File([blob], name || 'image', { type: blob.type || 'image/png' }));
  }
  /* Resolution policy for local photos (QA-015): keep the original pixels up to a device-class ceiling; the editor
     works on a downscaled preview (le-objects), export renders from the original. `saver` keeps the old aggressive rules. */
  var INGEST_CEIL = { older: 4096, modern: 6000, desktop: 8000 };
  var INGEST_UP = { older: 'modern', modern: 'desktop', desktop: 'huge' };
  var REENCODE_BYTES = 25 * 1024 * 1024;
  var LARGE_PX = 24e6;   /* 24 megapixels and up count as "large" for the device-support check */
  function ingestPolicy() {
    var mode = (LE.perf && typeof LE.perf.mode === 'function') ? LE.perf.mode() : 'auto';
    var pm = (LE.perf && typeof LE.perf.previewMax === 'function') ? LE.perf.previewMax() : 2400;
    if (mode === 'saver') return { mode: mode, trigger: Math.round(pm * 1.4), target: pm, bytes: 8 * 1024 * 1024, quality: 0.82 };
    var tier = (LE.device && LE.device.tier) ? LE.device.tier() : 'desktop';
    var cls = mode === 'quality' ? INGEST_UP[tier] : tier;
    var ceil = cls === 'huge' ? 12000 : (INGEST_CEIL[cls] || 8000);
    return { mode: mode, trigger: ceil, target: ceil, bytes: REENCODE_BYTES, quality: 0.92 };
  }
  function hasAlphaCanvas(canvas) {
    try {
      var ctx = canvas.getContext('2d'), step = 256, w = canvas.width;
      for (var y = 0; y < canvas.height; y += step) {
        var d = ctx.getImageData(0, y, w, Math.min(step, canvas.height - y)).data;
        for (var i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
      }
    } catch (e) { return true; }
    return false;
  }
  function reencode(src, canvas, edge, quality) {
    var type = (/jpe?g/i.test(src.type || '') || !hasAlphaCanvas(canvas)) ? 'image/jpeg' : 'image/png';
    var c = edge && Math.max(canvas.width, canvas.height) > edge ? LE.fit(canvas, edge) : canvas;
    return LE.toBlob(c, type, type === 'image/jpeg' ? quality : undefined).then(function (blob) {
      /* Keep the camera details (Exif, XMP) of a re-saved JPEG for the Metadata app: le-meta-carry.js, loaded only here. */
      if (type !== 'image/jpeg' || !/jpe?g/i.test(src.type || '') || !LE.modules || !LE.modules.need) return blob;
      return LE.modules.need('metacarry').then(function () { return LE.metaCarry(src, blob); }, function () { return blob; });
    }).then(function (blob) {
      var base = String(src.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
      var next = new File([blob], base + (type === 'image/png' ? '.png' : '.jpg'), { type: type });
      if (src.source) next.source = src.source;
      next._leResized = true;
      return { file: next, canvas: c };
    });
  }
  /* ---------- The photo store gives memory back (speed plan E5) ----------
     S.mem keeps a full-size canvas for every photo opened in this tab; nothing ever left it, so a long session held every
     photo of every design it had shown (about 115 MB after eight designs). Now a photo that belongs to no open work is let
     go, which leaves the store exactly as it is after a reload of the open design: every path that needs a photo already
     reads it from the saved copy then (ensureAssets when a design or a version opens, loadStored when one is added again).
     Never let go: a photo the open design lists (project.assets holds every photo it ever used, so Undo and its versions
     are covered) or shows on any page, on the canvas now, in a preview or in the undo history; one that is not in the
     store (`saved`); one that arrived a moment ago or while photos are still being read in. */
  function photosInUse() {
    var keep = {}, add = function (id) { keep[id] = 1; };
    var of = function (d) { if (d) LE.project.assetIds(d.pages ? d : { pages: [d] }).forEach(add); };
    try {
      if (S.project) of(S.project);
      of(doc());
      if (S.preview) { of(S.preview.pre); of(S.preview.version && S.preview.version.doc); }
    } catch (e) { return null; }   /* cannot tell: nothing goes */
    return keep;
  }
  function releasePhotos() {
    if (S.ingesting > 0 || busy()) return -1;
    var keep = photosInUse();
    if (!keep) return 0;
    var hist = '';
    try { hist = JSON.stringify(scene._hist || '') + JSON.stringify((S.pageHist && S.pageHist.state && S.pageHist.state()) || ''); } catch (e) { return 0; }
    var now = Date.now(), fresh = S.project ? 2000 : 60000, n = 0;
    Object.keys(S.mem).forEach(function (id) {
      var m = S.mem[id];
      if (!m || !m.saved || keep[id] || now - (m.at || 0) < fresh || hist.indexOf(id) >= 0) return;
      delete S.mem[id];
      if (scene.removeAsset) scene.removeAsset(id);
      else if (scene._assets && scene._assets[id]) { if (scene._assets[id].url) { try { URL.revokeObjectURL(scene._assets[id].url); } catch (e) {} } delete scene._assets[id]; }
      n++;
    });
    return n;
  }
  function releasePhotosSoon(ms) {
    clearTimeout(S.relT);
    S.relT = setTimeout(function () {
      var run = function () { if (releasePhotos() < 0) releasePhotosSoon(1500); };
      if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 800 }); else run();
    }, ms || 1200);
  }
  function ingest(file) {
    S.ingesting = (S.ingesting || 0) + 1;
    var settle = function () { S.ingesting = Math.max(0, (S.ingesting || 1) - 1); };
    var p = ingestFile(file);
    p.then(settle, settle);
    return p;
  }
  function ingestFile(file) {
    if (!file) return Promise.reject(new Error('No file'));
    if (file.type && !/^image\//.test(file.type)) return Promise.reject(new Error('Choose an image file.'));
    var cap = LE.project.LIMITS.assetBytes;
    var pol = ingestPolicy();
    var tooBig = function () { return new Error('That photo is too large for this browser.'); };
    var name = file.name || 'photo';
    var large = false, small = null;
    return decode(file, name).then(function (canvas) {
      /* Device support: a very large photo is where memory runs out first. Ask (via LE.support) only when the
         verdict is not ok; a cancel releases the decoded pixels. */
      if (!canvas || canvas.width * canvas.height < LARGE_PX || !(LE.support && LE.support.gate)) return canvas;
      large = true;
      var ran = false;
      return LE.support.gate('studio.large-photos', { title: 'Open a large photo', run: function () { ran = true; return canvas; } }).then(function (cv) {
        if (ran) return cv;
        try { canvas.width = 1; canvas.height = 1; } catch (e) {}
        var err = new Error('The photo was not opened.'); err.cancelled = true; throw err;
      });
    }).then(function (canvas) {
      if (!canvas || !canvas.width) throw new Error('Could not open that file. Use a JPG, PNG or WebP picture.');
      var edge = Math.max(canvas.width, canvas.height);
      var shrink = edge > pol.trigger;
      var heavy = file.size > pol.bytes || file.size > cap;
      if (file._leResized || !LE.toBlob || (!shrink && !heavy)) {
        if (file.size > cap) throw tooBig();
        return { file: file, canvas: canvas };
      }
      var target = shrink ? pol.target : edge;
      return reencode(file, canvas, shrink ? target : 0, pol.quality).then(function (out) {
        if (out.canvas !== canvas) { try { canvas.width = 1; canvas.height = 1; } catch (e) {} }
        if (out.file.size <= cap) return out;
        return reencode(file, out.canvas, 0, 0.8).then(function (again) { if (again.file.size > cap) throw tooBig(); return again; });
      }, function () {
        if (file.size > cap) throw tooBig();
        return { file: file, canvas: canvas };
      }).then(function (out) {
        if (out.file !== file) {
          out.note = shrink
            ? 'This photo was reduced to ' + Math.max(out.canvas.width, out.canvas.height) + ' px ' + (out.canvas.width >= out.canvas.height ? 'wide' : 'tall') + ' to fit this device.'
            : 'This photo was compressed to keep the file under ' + Math.round(pol.bytes / 1048576) + ' MB; its pixel size is unchanged.';
        }
        return out;
      });
    }).then(function (pair) {
      if (pair.note) toast(pair.note);
      var blob = pair.file;
      var source = blob.source || file.source;
      return makeThumb(pair.canvas, 240).then(function (thumb) {
        small = thumb;
        var info = { blob: blob, name: blob.name || name, type: blob.type || 'image/png', width: pair.canvas.width, height: pair.canvas.height, thumb: thumb };
        if (source) info.source = source;
        return LE.project.putAsset(info);
      }).then(function (meta) {
        if (small && !urlCache.get(meta.id)) urlCache.set(meta.id, URL.createObjectURL(small));   /* its tile needs no read back */
        S.mem[meta.id] = { meta: meta, canvas: pair.canvas, saved: true, at: Date.now() };   /* saved: it is in the store, so it can be let go and read again (releasePhotos) */
        scene.addAsset(meta.id, pair.canvas);
        if (S.project) S.project.assets[meta.id] = meta;
        if (large && LE.support) LE.support.reportSuccess('studio.large-photos');
        return meta;
      });
    }).then(null, function (err) {
      if (large && LE.support && !(err && err.cancelled) && !/too large for this browser/.test(String(err && err.message))) LE.support.reportFailure('studio.large-photos', err);
      throw err;
    });
  }
  function assetMeta(rec, canvas) {
    var meta = { id: rec.id, type: rec.type, name: rec.name, width: canvas.width, height: canvas.height, bytes: rec.bytes, original: true };
    var s = rec.source;
    if (s && typeof s === 'object') {
      var source = {};
      if (s.provider) source.provider = String(s.provider).slice(0, 40);
      if (s.photographer) source.photographer = String(s.photographer).slice(0, 160);
      if (s.pageUrl && /^https?:\/\//i.test(s.pageUrl)) source.pageUrl = String(s.pageUrl).slice(0, 500);
      if (s.photographerUrl && /^https?:\/\//i.test(s.photographerUrl)) source.photographerUrl = String(s.photographerUrl).slice(0, 500);
      if (s.license) source.license = String(s.license).slice(0, 80);
      if (s.attribution) source.attribution = String(s.attribution).slice(0, 600);
      if (source.provider || source.photographer || source.pageUrl || source.license || source.attribution) meta.source = source;
    }
    return meta;
  }
  function ensureAssets(ids) {
    return Promise.all(ids.map(function (id) {
      if (S.mem[id]) { scene.addAsset(id, S.mem[id].canvas); return null; }
      return LE.project.assetRecord(id).then(function (rec) {
        if (!rec) return 'missing';
        return decode(rec.blob, rec.name).then(function (canvas) {
          S.mem[id] = { meta: assetMeta(rec, canvas), canvas: canvas, saved: true, at: Date.now() };
          scene.addAsset(id, canvas);
          return null;
        });
      }).catch(function () { return 'missing'; });
    })).then(function (r) { return r.filter(Boolean).length; });
  }
  function pickFiles(mode) {
    if (mode === 'project') { E.fileProject.click(); return; }
    if (mode === 'recipe') { E.fileRecipe.click(); return; }
    if (mode === 'batch') { E.fileBatch.click(); return; }
    E.file.dataset.mode = mode || 'add';
    E.file.click();
  }
  E.file.addEventListener('change', function () {
    var files = [].slice.call(E.file.files || []);
    var mode = E.file.dataset.mode || 'add';
    E.file.value = '';
    if (mode === 'replace') { replaceImage(files[0]); return; }
    if (mode === 'tray') { addFiles(files, { trayOnly: true }); return; }
    if (mode === 'size') { openPhotoSized(files); return; }
    addFiles(files);
  });
  E.fileProject.addEventListener('change', function () {
    var f = E.fileProject.files && E.fileProject.files[0];
    E.fileProject.value = '';
    if (f) importProject(f);
  });
  E.fileRecipe.addEventListener('change', function () {
    var f = E.fileRecipe.files && E.fileRecipe.files[0];
    E.fileRecipe.value = '';
    if (f && S.onRecipeFile) S.onRecipeFile(f);
  });
  E.fileBatch.addEventListener('change', function () {
    var fs = [].slice.call(E.fileBatch.files || []);
    E.fileBatch.value = '';
    if (S.onBatchFiles) S.onBatchFiles(fs);
  });

  function isKind(f, kind) { var k = LE.files.kindOfName(f && f.name); return !!k && k.kind === kind; }   /* new and old endings, "(1)" copies */
  function addFiles(files, opts) {
    opts = opts || {};
    files = (files || []).filter(Boolean);
    var design = LE.design && LE.design.isDesignFile ? files.filter(LE.design.isDesignFile)[0] : null;
    if (design) { LE.design.studioImport(ctx, design); return Promise.resolve(); }
    var proj = files.filter(function (f) { return isKind(f, 'pack') || f.type === 'application/zip'; });
    if (proj.length) { importProject(proj[0]); return Promise.resolve(); }
    var imgs = files.filter(function (f) { return !f.type || /^image\//.test(f.type); });
    if (!imgs.length) { toast('Choose an image file.'); return Promise.resolve(); }
    /* One picture chosen while a photo frame is selected goes into the frame, as a stock photo does. */
    var frame = !opts.trayOnly && !opts.at && S.project && imgs.length === 1 ? frameTarget() : null;
    /* The Photos list shows a shimmering tile for each one at once (le-studio-photos.js), until it is read. */
    var waits = imgs.map(function (f) { return { id: newId('wait'), name: f.name || 'photo' }; });
    S.adding = (S.adding || []).concat(waits);
    photosChanged({ waiting: waits.length });
    if (photoMenu() && isPhone() && S.sheet === 'peek') openSheet('half');   /* picked from the menu: the new tiles are in view */
    /* A photo still decoding shows a shimmering stand-in on the canvas (at the drop point, else the middle) after 150 ms,
       so a big phone picture never looks like nothing happened. */
    var wait = null, waitT = S.project && !opts.trayOnly && imgs.length ? setTimeout(function () {
      var sr = E.stage.getBoundingClientRect(), sc = E.sceneEl.getBoundingClientRect(), d = doc();
      var side = Math.max(72, Math.min(220, d.width * S.view.zoom * 0.3));
      var cx = opts.at ? sc.left + S.view.panX + opts.at.x * S.view.zoom : sc.left + sc.width / 2;
      var cy = opts.at ? sc.top + S.view.panY + opts.at.y * S.view.zoom : sc.top + sc.height / 2;
      wait = document.createElement('div');
      wait.className = 'sx-photo-wait';
      wait.setAttribute('role', 'status');
      wait.innerHTML = '<span>' + (imgs.length > 1 ? 'Adding ' + imgs.length + ' photos…' : 'Adding photo…') + '</span>';
      wait.style.cssText = 'left:' + Math.round(cx - sr.left - side / 2) + 'px;top:' + Math.round(cy - sr.top - side * 0.4) + 'px;width:' + Math.round(side) + 'px;height:' + Math.round(side * 0.8) + 'px';
      E.stage.appendChild(wait);
    }, 150) : 0;
    var unwait = function () { clearTimeout(waitT); if (wait && wait.parentNode) wait.parentNode.removeChild(wait); wait = null; };
    var chain = Promise.resolve(), ready = [], failed = '';
    imgs.forEach(function (f, i) {
      chain = chain.then(function () { return ingest(f); }).then(function (meta) {
        if (!S.project) { newBlankFromMeta(meta); return; }   /* nothing open: the first photo is the design, the rest go on it */
        ready.push(meta.id);
      }).catch(function (err) { failed = (err && err.message) || 'Could not open that file. Use a JPG, PNG or WebP picture.'; }).then(function () {
        S.adding = S.adding.filter(function (w) { return w !== waits[i]; });
        photosChanged({ waiting: 0 });
      });
    });
    return chain.then(function () {
      unwait();
      if (opts.trayOnly) { if (ready.length) toast('Added to Uploads'); }
      else if (ready.length && S.project) {
        var cur = frame && L(frame.id), m = S.mem[ready[0]];
        if (cur && m && cur.type === 'image') {
          patch(cur.id, { src: ready[0], crop: coverCrop(m.canvas.width, m.canvas.height, null, cur.w, cur.h, null) });
          if (cur.id === S.baseId) studio().baseRegion = { x: 0, y: 0, w: 1, h: 1 };
          addedToast('Photo placed in the frame');
        } else {
          if (S.preview) cancelPreview();
          var ids = batch(function () { return ready.map(function (id, i) { return placeImage(id, opts.at, i); }); }).filter(Boolean);
          if (ids.length) { scene.select(ids); addedToast(ids.length > 1 ? ids.length + ' photos added' : 'Photo added'); inView(ids[ids.length - 1]); }
        }
      }
      if (failed) toast(failed);
      markDirty();
    }).catch(function (err) { unwait(); toast((err && err.message) || 'Could not open that file. Use a JPG, PNG or WebP picture.'); });
  }
  /* What was added, and the one tap that takes it back. */
  function addedToast(msg) { toast(msg || 'Photo added', { action: { label: 'Undo', fn: function () { cmd('undo'); } } }); }
  /* The menus that list photos (Photos, Elements › Photos, Background › Photo...) draw what changed: window event "le-photos".
     LE.project.putAsset says it for every photo kept, by whichever route; here: one is being read, or is done. */
  function photosChanged(detail) { try { window.dispatchEvent(new CustomEvent('le-photos', { detail: detail || {} })); } catch (e) { /* the list is right when it is opened again */ } }
  /* A menu that shows this device's photos is open. */
  function photoMenu() { return !!S.panel && (S.panel === 'uploads' || (S.panel === 'elements' && !!E.panelBody.querySelector('.ph-results'))); }
  /* A picture just added that is off the screen (zoomed in or scrolled away): the whole page comes back into view. */
  function inView(id) {
    setTimeout(function () {
      var r = L(id) && !S.pointer ? scene.screenRect(id) : null;
      if (!r) return;
      var sc = E.sceneEl.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < sc.left || x > sc.right || y < sc.top || y > sc.bottom) { S.autoFit = true; fit(); }
    }, 420);
  }
  /* A photo added to the page is a new picture on top: up to 70% of the page either way, in its own proportions, centred
     (a small step aside when a picture already sits exactly there), or at a drop point. nth: the nth of several dropped together. */
  function placeImage(id, at, nth) {
    var m = S.mem[id];
    if (!m) return null;
    var d = doc();
    var s = Math.min(d.width * 0.7 / m.canvas.width, d.height * 0.7 / m.canvas.height);
    var w = m.canvas.width * s, hh = m.canvas.height * s;
    var step = Math.min(d.width, d.height) * 0.04, cx = d.width / 2, cy = d.height / 2;
    if (at) { cx = at.x + step * (nth || 0); cy = at.y + step * (nth || 0); }
    else {
      var pics = scene.layers().filter(function (l) { return l.type === 'image' && !l.hidden && !coversPage(l); });
      var taken = function (x, y) { return pics.some(function (l) { return Math.abs(l.x + l.w / 2 - x) < step / 2 && Math.abs(l.y + l.h / 2 - y) < step / 2; }); };
      var most = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
      for (var i = 0, x = cx, y = cy; taken(x, y) && i < 24; i++) {
        var q = most[(i / 3 | 0) % 4], far = (i % 3 + 1 + (i / 12 | 0) * 0.5) * step;
        x = cx + q[0] * Math.min(far, (d.width - w) / 2 || far); y = cy + q[1] * Math.min(far, (d.height - hh) / 2 || far);
        if (!taken(x, y)) { cx = x; cy = y; break; }
      }
    }
    scene.setTool('select');
    return scene.add({ type: 'image', src: id, x: cx - w / 2, y: cy - hh / 2, w: w, h: hh, name: (m.meta.name || 'Photo').replace(/\.[^.]+$/, '').slice(0, 40) });
  }
  /* A layer that fills the page reads as the page's background, whatever made it (a template's photo slot, a photo opened
     as a design). */
  function coversPage(l) {
    var d = doc();
    return !!l && l.w >= d.width * 0.9 && l.h >= d.height * 0.9 && l.x <= d.width * 0.06 && l.y <= d.height * 0.06;
  }
  /* The selected photo frame a photo should go into, or null: an empty slot, a photo in a shape, a collage or grid cell.
     A finished picture is never swapped for the one being added: not a template's photo that only happens to be a slot
     (200 of the templates have one filling the page: adding a photo replaced the background), nor one covering the page. */
  function frameTarget() {
    var l = one();
    if (!l || l.locked || l.type !== 'image') return null;
    if (!l.src) return l;
    if (coversPage(l)) return null;
    return (l.mask && l.mask !== 'none' && l.mask !== 'rounded-rectangle') || l.name === 'Photo cell' || l.name === 'Frame' || (l.slot && scene._isCollageCell && scene._isCollageCell(l)) ? l : null;
  }
  function replaceSpec(input) {
    if (!input) return null;
    if (typeof input === 'string') return /^[a-f0-9]{64}$/.test(input) ? { id: input } : null;
    if (typeof Blob !== 'undefined' && input instanceof Blob) {
      var file = input instanceof File ? input : new File([input], 'photo.jpg', { type: input.type || 'image/jpeg' });
      return { file: file };
    }
    var blob = input.file || input.blob;
    if (typeof Blob !== 'undefined' && blob instanceof Blob) {
      var named = blob instanceof File ? blob : new File([blob], input.name || 'photo.jpg', { type: blob.type || 'image/jpeg' });
      if (input.source && !named.source) named.source = input.source;
      return { file: named };
    }
    if (input.id && /^[a-f0-9]{64}$/.test(input.id)) return { id: input.id };
    return null;
  }
  function loadStored(id) {
    if (S.mem[id] && S.mem[id].canvas) return Promise.resolve(S.mem[id].meta);
    return LE.project.assetRecord(id).then(function (rec) {
      if (!rec || !rec.blob) throw new Error('That photo is not on this device.');
      return decode(rec.blob, rec.name).then(function (canvas) {
        var meta = assetMeta(rec, canvas);
        S.mem[id] = { meta: meta, canvas: canvas, saved: true, at: Date.now() };
        scene.addAsset(id, canvas);
        if (S.project) S.project.assets[id] = Object.assign({}, S.project.assets[id] || {}, meta);
        return meta;
      });
    });
  }
  function replaceImage(input) {
    var l = one();
    if (!l || l.type !== 'image') return Promise.resolve(null);
    var spec = replaceSpec(input);
    if (!spec) return Promise.resolve(null);
    var layerId = l.id;
    var ready = spec.id ? loadStored(spec.id) : ingest(spec.file);
    return ready.then(function (meta) {
      var mem = meta && S.mem[meta.id];
      var cur = L(layerId);
      if (!mem || !mem.canvas || !cur || cur.type !== 'image') throw new Error('Could not open that file. Use a JPG, PNG or WebP picture.');
      var crop = coverCrop(mem.canvas.width, mem.canvas.height, null, cur.w, cur.h, null);
      var name = String(meta.name || 'Photo').replace(/\.[^.]+$/, '').slice(0, 40);
      patch(layerId, { src: meta.id, crop: crop, name: name });
      if (layerId === S.baseId) studio().baseRegion = { x: 0, y: 0, w: 1, h: 1 };
      toast('Image replaced, edits kept');
      return meta;
    }).catch(function (err) { toast((err && err.message) || 'Could not replace that photo.'); return null; });
  }
  function openReplace() {
    var l = one();
    if (!l || l.type !== 'image') { toast('Select a photo to replace.'); return; }
    if (window.LEStudioCollage && typeof LEStudioCollage.openReplace === 'function') { LEStudioCollage.openReplace(ctx); return; }
    pickFiles('replace');
  }

  /* ---------- Geometry ---------- */
  function coverCrop(iw, ih, reg, W, H, focal) {
    reg = reg || { x: 0, y: 0, w: 1, h: 1 };
    focal = focal || { x: 0.5, y: 0.5 };
    var rw = iw * reg.w, rh = ih * reg.h;
    var A = rw / rh, T = W / H;
    var c = { x: reg.x, y: reg.y, w: reg.w, h: reg.h };
    if (A > T) {
      c.w = reg.w * (T / A);
      c.x = clamp(reg.x + reg.w * focal.x - c.w / 2, reg.x, reg.x + reg.w - c.w);
    } else {
      c.h = reg.h * (A / T);
      c.y = clamp(reg.y + reg.h * focal.y - c.h / 2, reg.y, reg.y + reg.h - c.h);
    }
    return { x: r6(c.x), y: r6(c.y), w: r6(c.w), h: r6(c.h) };
  }
  /* Text on a page that gets wider for its height (a square post copied to 16:9) re-flows instead of shrinking with the
     content: its box keeps its share of the page width, and its type shrinks only by the geometric mean of the two scales
     (at most 1.3 × the height scale), so a headline takes fewer lines at a readable size. le-link.js adaptPage does the same. */
  function textReflow(w0, h0, W, H) {
    var sx = W / w0, sy = H / h0;
    return sx > sy * 1.05 ? { w: sx, k: Math.min(Math.sqrt(sx * sy), sy * 1.3, sx) } : null;
  }
  function scaleLayer(l, w0, h0, W, H, s, scaleContent) {
    var cx = (l.x + l.w / 2) / w0 * W, cy = (l.y + l.h / 2) / h0 * H;
    if (!scaleContent) { l.x = r3(cx - l.w / 2); l.y = r3(cy - l.h / 2); return; }
    var rf = l.type === 'text' ? textReflow(w0, h0, W, H) : null;
    if (rf) s = rf.k;
    l.w = r3(l.w * (rf ? rf.w : s)); l.h = r3(l.h * s);
    l.x = r3(cx - l.w / 2); l.y = r3(cy - l.h / 2);
    if (l.shadow) { l.shadow.blur = r3(l.shadow.blur * s); l.shadow.x = r3(l.shadow.x * s); l.shadow.y = r3(l.shadow.y * s); }
    if (window.LE && window.LE.fxBoot) window.LE.fxBoot.rescale(l, s);   /* expert effects: lengths in document pixels follow the content */
    if (l.type === 'text') {
      l.size = r3(l.size * s);
      l.letterSpacing = r3((l.letterSpacing || 0) * s);
      if (l.stroke) l.stroke.width = r3(l.stroke.width * s);
      if (l.background) { l.background.padding = r3(l.background.padding * s); if (l.background.radius < 999) l.background.radius = r3(l.background.radius * s); }
    } else if (l.type === 'shape') {
      if (l.stroke) { l.stroke.width = r3(l.stroke.width * s); if (l.stroke.dash) l.stroke.dash = l.stroke.dash.map(function (d) { return r3(d * s); }); }
      l.radius = r3((l.radius || 0) * s);
      if (l.params && l.params.radius != null) l.params.radius = r3(l.params.radius * s);
    } else if (l.type === 'image') {
      l.radius = r3((l.radius || 0) * s);
      if (l.border) l.border.width = r3(l.border.width * s);
    } else if (l.type === 'path') {
      l.points = l.points.map(function (p) { return [r3(p[0] * s), r3(p[1] * s), p[2]]; });
      l.width = r3(l.width * s);
    }
  }
  function reframeBase(l, W, H, o, s) {
    var m = S.mem[l.src];
    if (!m) return false;
    var iw = m.canvas.width, ih = m.canvas.height;
    var reg = o.region || { x: 0, y: 0, w: 1, h: 1 };
    l.rotation = 0;
    if (o.fit === 'contain') {
      l.crop = clone(reg);
      var rw = iw * reg.w, rh = ih * reg.h, k = Math.min(W / rw, H / rh);
      l.w = r3(rw * k); l.h = r3(rh * k);
      l.x = r3((W - l.w) / 2); l.y = r3((H - l.h) / 2);
    } else if (o.fit === 'stretch') {
      l.crop = clone(reg);
      l.x = 0; l.y = 0; l.w = W; l.h = H;
    } else {
      l.crop = coverCrop(iw, ih, reg, W, H, o.focal);
      l.x = 0; l.y = 0; l.w = W; l.h = H;
    }
    if (o.scaleContent) {
      l.radius = r3((l.radius || 0) * s);
      if (l.border) l.border.width = r3(l.border.width * s);
    }
    return true;
  }
  function computeResize(from, W, H, o) {
    var d = clone(from);
    var w0 = d.width, h0 = d.height;
    W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
    d.width = W; d.height = H;
    var s = Math.min(W / w0, H / h0);
    var groups = [];
    d.layers.forEach(function (l) {
      if (l.type === 'group') { groups.push(l); return; }
      if (o.baseId && l.id === o.baseId && l.type === 'image' && reframeBase(l, W, H, o, s)) return;
      scaleLayer(l, w0, h0, W, H, s, o.scaleContent);
    });
    groups.forEach(function (g) {
      var kids = d.layers.filter(function (l) { return l.groupId === g.id && l.type !== 'group'; });
      if (!kids.length) { scaleLayer(g, w0, h0, W, H, s, o.scaleContent); return; }
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      kids.forEach(function (k) { x0 = Math.min(x0, k.x); y0 = Math.min(y0, k.y); x1 = Math.max(x1, k.x + k.w); y1 = Math.max(y1, k.y + k.h); });
      g.x = r3(x0); g.y = r3(y0); g.w = r3(x1 - x0); g.h = r3(y1 - y0);
    });
    return d;
  }
  function fp(d) { return LE.project.fingerprint(JSON.stringify(d)); }
  function resizeSource(cur, chain) {
    var st = studio();
    var base = S.baseId && cur.layers.filter(function (l) { return l.id === S.baseId; })[0];
    if (chain) return { from: cur, region: base ? clone(base.crop) : null, source: 'current' };
    var from = st.anchor && st.lastResult && st.lastResult === fp(cur) ? st.anchor : cur;
    return { from: from, region: clone(st.baseRegion || { x: 0, y: 0, w: 1, h: 1 }), source: 'original' };
  }
  function sizeOpts(extra) {
    var st = studio();
    return Object.assign({ fit: st.fit || 'cover', focal: st.focal || { x: 0.5, y: 0.5 }, scaleContent: st.scaleContent !== false, baseId: baseLayer() ? S.baseId : null }, extra || {});
  }
  function previewSize(W, H, label, extra) {
    if (!S.project) return;
    if (S.preview && S.preview.type !== 'size') return;
    if (!S.preview) { S.preview = { type: 'size', pre: doc(), sel: sel() }; S.silent = true; setSave('preview'); }
    var o = sizeOpts(extra);
    var src = resizeSource(S.preview.pre, S.chain);
    o.region = src.region;
    var d = computeResize(src.from, W, H, o);
    S.preview.doc = d;
    S.preview.target = { W: Math.round(W), H: Math.round(H), label: label || (Math.round(W) + ' × ' + Math.round(H)), o: o, src: src };
    replaceDoc(d, false);
    scene.select([]);
    showSizeBar();
    peekSheet();
    fit();
    renderToolbar();
  }
  function cancelPreview() {
    var p = S.preview;
    if (!p) return;
    S.preview = null;
    replaceDoc(p.pre, false);
    S.silent = false;
    if (p.sel) scene.select(p.sel);
    hideBar();
    fit();
    setSave(S.dirty ? 'dirty' : 'saved');
    renderToolbar();
    renderFoot();
    if (p.type === 'size' && S.panel === 'design') renderPanel(true);
  }
  function commitSize() {
    var p = S.preview;
    if (!p || p.type !== 'size' || !p.target) return;
    var t = p.target;
    S.preview = null;
    replaceDoc(p.pre, false);
    S.silent = false;
    replaceDoc(p.doc, true);
    var st = studio();
    st.anchor = t.src.from;
    st.lastResult = fp(doc());
    st.fit = t.o.fit;
    st.focal = t.o.focal;
    st.scaleContent = t.o.scaleContent;
    pushSize({ type: 'resize', label: t.label, from: { w: p.pre.width, h: p.pre.height }, to: { w: t.W, h: t.H }, fit: t.o.fit, source: t.src.source, scaleContent: t.o.scaleContent, before: p.pre });
    hideBar();
    fit();
    renderFoot();
    renderToolbar();
    markDirty();
    toast('Resized to ' + t.W + ' × ' + t.H + (t.src.source === 'original' ? ' from the original' : ' from the current result'));
    fire('resize');
    if (S.panel === 'design') renderPanel(true);
  }
  function pushSize(entry) {
    entry.id = newId('s');
    entry.at = Date.now();
    var list = S.project.sizeHistory = S.project.sizeHistory || [];
    list.push(entry);
    if (list.length > 50) list.splice(0, list.length - 50);
    LE.project.log(entry.type === 'revert' ? 'size-reverted' : 'resized', S.project.id, { label: entry.label, from: entry.from, to: entry.to, fit: entry.fit, source: entry.source });
  }
  function applySizeNow(W, H, label, extra) {
    previewSize(W, H, label, extra);
    commitSize();
  }
  function resetSize() {
    var st = studio();
    var os = st.originalSize || (S.project.sizeHistory[0] && S.project.sizeHistory[0].from);
    if (!os) { toast('This design is already at its original size.'); return; }
    var chain = S.chain;
    S.chain = false;
    previewSize(os.w, os.h, 'Original size');
    commitSize();
    S.chain = chain;
  }
  function revertSize(entryId) {
    var list = (S.project && S.project.sizeHistory) || [];
    var e = list.filter(function (x) { return x.id === entryId; })[0];
    if (!e || !e.before) return;
    var cur = doc();
    replaceDoc(e.before, true);
    e.reverted = true;
    var st = studio();
    st.anchor = null;
    st.lastResult = '';
    pushSize({ type: 'revert', label: 'Reverted ' + (e.label || 'resize'), from: { w: cur.width, h: cur.height }, to: { w: e.before.width, h: e.before.height }, fit: e.fit, source: 'original', scaleContent: e.scaleContent, before: cur });
    fit();
    renderFoot();
    markDirty();
    toast('Back to ' + e.before.width + ' × ' + e.before.height);
    fire('resize');
    if (S.panel === 'design' || S.panel === 'history') renderPanel(true);
  }
  function showSizeBar() {
    var p = S.preview;
    if (!p || !p.target) return;
    var st = sizeOpts();
    var t = p.target;
    E.bar.hidden = false;
    E.bar.className = 'sx-bar is-size' + (isPhone() ? ' is-top' : '');
    E.bar.innerHTML = '<div class="sx-bar-info"><span class="sx-eyebrow">Previewing</span><strong>' + esc(t.label) + '</strong><small>' + t.W + ' × ' + t.H + ' px · from ' + (t.src.source === 'original' ? 'original' : 'current result') + '</small></div>' +
      '<div class="sx-bar-fit"></div><div class="sx-bar-act"><button type="button" class="btn btn-sm btn-ghost" data-cmd="sizeCancel">Cancel</button><button type="button" class="btn btn-sm btn-gold" data-cmd="sizeUse">' + ic('check') + 'Use this size</button></div>';
    var fitHost = E.bar.querySelector('.sx-bar-fit');
    if (baseLayer()) {
      fitHost.appendChild(ui.seg([['cover', 'Fill'], ['contain', 'Fit'], ['stretch', 'Stretch']], t.o.fit, function (v) {
        studio().fit = v;
        previewSize(t.W, t.H, t.label, { fit: v });
      }, 'sx-seg-sm'));
    }
    var tog = h('<label class="sx-mini-toggle"><input type="checkbox"' + (st.scaleContent ? ' checked' : '') + '><span>Scale content</span></label>');
    tog.querySelector('input').onchange = function (e) { studio().scaleContent = e.target.checked; previewSize(t.W, t.H, t.label, { scaleContent: e.target.checked }); };
    fitHost.appendChild(tog);
  }
  function hideBar() { E.bar.hidden = true; E.bar.innerHTML = ''; }

  function hiddenRender(d, scale, opts) {
    opts = opts || {};
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:96px;height:96px;pointer-events:none;';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
    var sc = new LE.Scene({ el: host, width: d.width, height: d.height });
    Object.keys(S.mem).forEach(function (id) {
      var m = S.mem[id];
      if (opts.small) {
        if (!m.small) m.small = LE.fit(m.canvas, 900);
        sc.addAsset(id, m.small);
      } else sc.addAsset(id, m.canvas);
    });
    sc.load(d);
    function done() { try { sc.destroy(); } catch (e) {} host.remove(); }
    return sc.render(scale, { includeBackground: opts.includeBackground !== false }).then(function (c) { done(); return c; }, function (err) { done(); throw err; });
  }
  function compareSizes(list) {
    var src = resizeSource(doc(), S.chain);
    var o = sizeOpts({ region: src.region });
    return Promise.all(list.map(function (sz) {
      var d = computeResize(src.from, sz.w, sz.h, o);
      var scale = Math.min(1, 360 / Math.max(sz.w, sz.h));
      return hiddenRender(d, scale, { small: true }).then(function (c) { return { size: sz, canvas: c }; });
    }));
  }

  /* ---------- Artboard capture (cheap preview pixels) ---------- */
  function artboard(maxEdge) {
    var c = E.sceneEl.querySelector('canvas.le-view');
    var d = doc();
    if (!c || !c.clientWidth) return null;
    /* This copies the screen canvas, which is drawn a frame after a change: a redraw that is still waiting is drawn
       first, and a canvas that is not a picture of the page (under the start screen, not laid out) gives nothing.
       Copied too early it was empty, and an empty picture saved as JPEG is solid black. */
    if (scene.settle && !scene.settle()) return null;
    var k = c.width / c.clientWidth;
    var z = scene.zoom();
    var sx = S.view.panX * k, sy = S.view.panY * k, sw = d.width * z * k, sh = d.height * z * k;
    var x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(c.width, sx + sw), y1 = Math.min(c.height, sy + sh);
    if (x1 - x0 < 2 || y1 - y0 < 2) return null;
    var scale = Math.min(1, (maxEdge || 360) / Math.max(sw, sh));
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * scale));
    out.height = Math.max(1, Math.round(sh * scale));
    var ctx2 = out.getContext('2d');
    ctx2.drawImage(c, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * scale, (y0 - sy) * scale, (x1 - x0) * scale, (y1 - y0) * scale);
    /* whole: the page is all inside the canvas (zoomed in, part of it is off screen and missing from the copy) */
    out.whole = sx >= -1 && sy >= -1 && sx + sw <= c.width + 1 && sy + sh <= c.height + 1;
    return out;
  }
  /* A design's list picture is a JPEG, which has no see-through: without paper under it a transparent page, or the part
     of a page that was off screen, comes out black. */
  function onPaper(c) {
    var x = c.getContext('2d');
    x.save();
    x.globalCompositeOperation = 'destination-over';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    x.restore();
    return c;
  }
  /* The picture of the design for the lists. The copy of the screen when the whole page is on screen. Otherwise (zoomed
     in, panned away, or the canvas is covered) the scene draws the whole page small from the previews it holds; only if it
     cannot is the picture the design already has kept (null). */
  function listThumb(p, max) {
    var c = artboard(max);
    if (!(c && c.whole) && scene.thumb) c = scene.thumb(max) || c;
    else if (!(c && c.whole) && (S.thumbs[p.id] || S.thumbKept[p.id])) c = null;
    return c ? LE.toBlob(onPaper(c), 'image/jpeg', 0.8) : Promise.resolve(null);
  }
  /* True for a picture with nothing in it but black (what the early copies above were saved as). */
  function isBlack(src) {
    var t = document.createElement('canvas');
    t.width = t.height = 24;
    var x = t.getContext('2d');
    try { x.drawImage(src, 0, 0, 24, 24); var px = x.getImageData(0, 0, 24, 24).data; for (var i = 0; i < px.length; i += 4) { if (px[i] > 14 || px[i + 1] > 14 || px[i + 2] > 14) return false; } return true; } catch (e) { return false; }
  }
  /* A design saved with a black list picture by an earlier build puts it right when it is next opened: if the stored
     picture is all black and the page is not, a new one is written (the design itself and its date are not touched). */
  function healThumb(p) {
    if (!LE.project.setThumb || S.noSave) return;
    setTimeout(function () {
      if (S.project !== p || S.preview) return;
      LE.project.card(p.id).then(function (card) {
        if (!card || !card.thumb || S.project !== p) return null;
        return LE.load(new File([card.thumb], 'thumb.jpg', { type: card.thumb.type || 'image/jpeg' })).then(function (old) {
          if (!isBlack(old) || S.project !== p) return null;
          var c = artboard(360);
          if (!(c && c.whole) && scene.thumb) c = scene.thumb(360) || c;
          if (!c || isBlack(onPaper(c))) return null;   /* a page that really is black keeps its picture */
          return LE.toBlob(c, 'image/jpeg', 0.8).then(function (b) { S.thumbs[p.id] = b; return LE.project.setThumb(p.id, b); });
        });
      }).catch(function () { /* the next save makes a new picture anyway */ });
    }, 900);
  }

  /* ---------- Project lifecycle ---------- */
  function setProject(p) {
    if (S.project && (!p || S.project.id !== p.id)) { releaseUrls(); releasePhotosSoon(); }
    S.project = p;
    S.baseId = (p.meta && p.meta.studio && p.meta.studio.baseId) || null;
    S.known = {};
    S.pageThumbs = {};
    try { localStorage.setItem('le-studio-last', p.id); } catch (e) {}
    renderHead();
  }
  function loadPage(i) {
    var p = S.project;
    p.activePage = clamp(i, 0, p.pages.length - 1);
    S.silent = true;
    scene.load(p.pages[p.activePage]);
    S.silent = false;
    S.layerCount = layerCount();
    setTimeout(function () { coachMark(0); }, 700);
    S.autoFit = true;
    fit();
    hideStart();
    renderToolbar();
    renderFoot();
    onHistory({ canUndo: false, canRedo: false });
    fire('page', p.activePage);
  }
  function newFromPhoto(file) {
    return ingest(file).then(function (meta) { newBlankFromMeta(meta, true); });
  }
  function newBlankFromMeta(meta, withBase) {
    var m = S.mem[meta.id];
    var w = m.canvas.width, hh = m.canvas.height;
    var baseId = newId('base');
    var page = LE.project.blankPage(w, hh);
    if (withBase !== false) page.layers.push({ id: baseId, type: 'image', name: 'Photo', src: meta.id, x: 0, y: 0, w: w, h: hh, crop: { x: 0, y: 0, w: 1, h: 1 } });
    var assets = {};
    assets[meta.id] = meta;
    var p = LE.project.create({
      name: (meta.name || 'Photo').replace(/\.[^.]+$/, '').slice(0, 80) || 'Photo design', pages: [page], assets: assets,
      studio: { baseId: withBase !== false ? baseId : null, fit: 'cover', focal: { x: 0.5, y: 0.5 }, scaleContent: true, originalSize: { w: w, h: hh }, baseRegion: { x: 0, y: 0, w: 1, h: 1 } }
    });
    setProject(p);
    loadPage(0);
    if (withBase !== false) scene.select([baseId]);
    saveNow({ created: true });
  }
  function newDesign(w, hh, name) {
    cancelPreview();
    var p = LE.project.create({ name: name || 'Untitled design', width: w, height: hh, studio: { originalSize: { w: w, h: hh }, fit: 'cover', focal: { x: 0.5, y: 0.5 }, scaleContent: true } });
    setProject(p);
    loadPage(0);
    saveNow({ created: true });
  }
  function useSample() {
    var c = LE.sample('scene');
    return LE.toBlob(c, 'image/png').then(function (blob) {
      return newFromPhoto(new File([blob], 'Sample scene.png', { type: 'image/png' }));
    });
  }
  function openProject(id, opts) {
    opts = opts || {};
    flushSave();
    return LE.project.open(id).then(function (p) { return startProject(p, opts); }).catch(function (err) { toast((err && err.message) || 'Could not open that design.'); throw err; });
  }
  function overPage() { return !E.modal.hidden || [].some.call(document.querySelectorAll('dialog[open], [aria-modal="true"]'), function (n) { return n.getClientRects().length > 0; }); }
  function startProject(p, opts) {
    opts = opts || {};
    cancelPreview();
    /* Modules this document uses (a collage, a cut-out, a maker page…) load before its first render (docs/LOADING.md). */
    var needs = LE.modules && LE.modules.forDoc ? LE.modules.forDoc(p) : null;
    return Promise.all([ensureAssets(LE.project.assetIds(p)), needs]).then(function (r) {
      var missing = r[0];
      Object.keys(p.assets || {}).forEach(function (id) { if (S.mem[id]) p.assets[id] = S.mem[id].meta; });
      setProject(p);
      loadPage(p.activePage || 0);
      S.thumbKept[p.id] = !opts.fresh;   /* a stored design has a list picture already; a zoomed-in save keeps it */
      healThumb(p);
      if (missing) toast(missing + ' photo' + (missing > 1 ? 's are' : ' is') + ' missing from this device.');
      /* (not over a dialog that opened meanwhile: it is about the page behind it) */
      else if (opts.toast && !overPage()) toast(opts.toast, opts.action ? { action: opts.action, passing: true } : null);
      if (S.panel) renderPanel(true);
      return p;
    });
  }
  function importProject(file) {
    if (LE.design && LE.design.isDesignFile && LE.design.isDesignFile(file)) return LE.design.studioImport(ctx, file);
    toast('Opening ' + LE.files.name(file.name || 'the design pack', 80) + '…', { ms: 1600 });
    return LE.project.importFile(file).then(function (p) {
      var warn = p.warnings || [];
      delete p.warnings;
      return startProject(p, { toast: 'Opened “' + p.name + '”' + (warn.length ? '. ' + warn[0] : '') });
    }).catch(function (err) { toast(((err && err.message) || 'That design pack could not be opened.') + (S.project ? ' Your open design was not changed.' : '')); });
  }
  /* Download a design pack: the open design, or a saved one from a list (its id and thumbnail). It always goes through the
     export gate (le-files-out.js), which leaves private extras out and asks only when there is something to say.
     → the file, or null when the person closed the dialog. */
  function exportProject(o) {
    o = o && o.id && !(S.project && o.id === S.project.id) ? o : null;
    if (!o && !S.project) return Promise.resolve();
    if (!o) syncProject();
    var thumb = o ? null : artboard(512);
    var tp = thumb ? LE.toBlob(thumb, 'image/png') : Promise.resolve((o && o.thumb) || null);
    return Promise.all([o ? LE.project.open(o.id) : S.project, tp, LE.modules.need('filesout')]).then(function (r) {
      return LE.filesOut.pack(ctx, { project: r[0], thumb: r[1] });
    }).catch(function (err) { toast((err && err.message) || 'Could not make the design pack.'); });
  }
  /* "Café" saves as "cafe", not "caf": accents come off the letters first, then anything else unsafe goes. */
  function plainLetters(s) { s = String(s || ''); return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s; }
  function safeName(n) { return plainLetters(n || 'design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').replace(/-{2,}/g, '-').toLowerCase().slice(0, 60) || 'design'; }
  /* The done card (le-done.js, the "done" module) says where the file went, with Download again and Share. The studio's own
     toast is the fallback when the module is not here. LE.done.show({ name, blob }) is the call other tools make. */
  function saidDone(blob, name) {
    var M = LE.modules;
    var first = false;
    try { first = localStorage.getItem('le-saveinfo-seen') !== '1'; if (first) localStorage.setItem('le-saveinfo-seen', '1'); } catch (e) {}
    /* The backup hint names a control that is on screen: the save status where it shows, otherwise the Menu (phones). */
    var pill = document.getElementById('sx-save'), pillShown = !!(pill && pill.getBoundingClientRect().width && getComputedStyle(pill).visibility !== 'hidden');
    var note = !first ? '' : pillShown ? 'Also kept on this device. For a backup, select "Saved on this device" at the top.' : 'Also kept on this device. For a backup, open Menu, then Download a copy of the file.';
    var go = function () { if (LE.done) { LE.done.show({ name: name, blob: blob, note: note }); return true; } return false; };
    if (go()) return;
    if (M && M.need && M.has && M.has('done')) M.need('done').then(function () { if (!go()) toast('Saved: ' + name); }, function () { toast('Saved: ' + name); });
    else toast('Saved: ' + name);
  }
  function download(blob, name) {
    /* One message system in the studio: the done card replaces the old "Download started" and "Downloaded 1.5 MB" toasts. */
    if (window.IT && IT.download) { IT.download(blob, name, { quiet: true }); saidDone(blob, name); return; }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  function syncProject() {
    var p = S.project;
    if (!p) return;
    if (!S.preview) { var was = p.pages[p.activePage]; p.pages[p.activePage] = carryPage(was, doc()); }
    var st = studio();
    st.baseId = baseLayer() ? S.baseId : null;
    if (!st.baseId) S.baseId = null;
  }
  /* What a page keeps when the scene rewrites it: its id, its name and hidden flag (le-studio-pages.js), and the pages
     module's in-memory key (not enumerable, so never saved). */
  function carryPage(from, to) {
    if (!from || !to) return to;
    if (from.id) to.id = from.id;
    if (from.name) to.name = from.name;
    if (from.hidden) to.hidden = true;
    if (from._k) Object.defineProperty(to, '_k', { value: from._k, configurable: true, writable: true });
    return to;
  }
  /* Pages a download of "all pages" includes: every page not hidden (all of them if every page is hidden). */
  function exportPages() {
    var ps = (S.project && S.project.pages) || [];
    var on = ps.map(function (x, i) { return i; }).filter(function (i) { return !ps[i].hidden; });
    return on.length ? on : ps.map(function (x, i) { return i; });
  }
  function markDirty() {
    if (!S.project || S.preview || S.noSave) return;
    S.dirty = true;
    S.edits = (S.edits || 0) + 1;
    setSave('dirty');
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(autoSave, 700);
  }
  /* Autosave draws a thumbnail and encodes it on the main thread. It never starts while a finger or the mouse is working
     on the canvas (drag, pause, drag): it waits for the release, then for an idle moment. A change is never left unsaved
     for long: after 5 s of waiting it saves anyway, and leaving the page saves at once (flushSave). */
  function autoSave() {
    if (!S.dirty) { S.saveWait = 0; return; }
    if (busy() && Date.now() - (S.saveWait || (S.saveWait = Date.now())) < 5000) { S.saveDue = true; clearTimeout(S.saveTimer); S.saveTimer = setTimeout(autoSave, 700); return; }
    S.saveDue = false;
    var run = function () {
      if (!S.dirty) { S.saveWait = 0; return; }
      if (busy() && Date.now() - (S.saveWait || (S.saveWait = Date.now())) < 5000) { clearTimeout(S.saveTimer); S.saveTimer = setTimeout(autoSave, 300); return; }
      S.saveWait = 0;
      saveNow();
    };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 600 }); else setTimeout(run, 0);
  }
  function saveNow(opts) {
    opts = opts || {};
    clearTimeout(S.saveTimer);
    if (!S.project || S.preview || S.noSave) return Promise.resolve(); /* S.noSave: headless agent sessions (le-agent.js) */
    syncProject();
    var p = S.project, edits = S.edits;
    var tp = listThumb(p, 360);
    return tp.then(function (thumb) {
      if (thumb) S.thumbs[p.id] = thumb;
      return LE.project.save(p, { thumb: thumb, created: opts.created }).then(function () {
        keepBump();   /* a panel that lists saved work (designs, versions, storage) is built again after a save */
        if (S.project !== p) return;
        /* A change made while this save was on its way is not in it: it stays unsaved, and its own autosave (markDirty's
           timer) writes it. Calling it saved here lost it until the next change. */
        if (S.edits === edits) { S.dirty = false; setSave('saved'); }
        else if (S.dirty) { clearTimeout(S.saveTimer); S.saveTimer = setTimeout(autoSave, 700); }
        /* Nothing drawn yet: the work is saved, and its picture (with the first version) follows a moment later, once. */
        if (!thumb && !S.thumbs[p.id] && S.bareOnce !== p.id) { S.bareOnce = p.id; setTimeout(function () { if (S.project === p) markDirty(); }, 400); if (!opts.snapshot) return; }
        if (Date.now() - S.lastSnap > 30000 || opts.snapshot) {
          S.lastSnap = Date.now();
          LE.project.snapshot(p.id, opts.label || '', { project: p, thumb: thumb || S.thumbs[p.id] }).catch(function () {});
        }
      });
    }).catch(function (err) { setSave('error'); if (window.LEPwa) LEPwa.reportQuotaError(err); });
  }
  function flushSave() { if (S.dirty) saveNow(); }
  function checkpoint(label) {
    if (!S.project) return Promise.resolve();
    return saveNow().then(function () {
      syncProject();
      var t = S.thumbs[S.project.id] || null;
      return LE.project.snapshot(S.project.id, label || ('Version ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), { project: S.project, thumb: t });
    }).then(function () { toast('Version saved on this device'); if (S.panel === 'history') renderPanel(true); });
  }
  function previewVersion(v) {
    if (!S.project || !v || !v.doc) return;
    cancelPreview();
    var vd = v.doc;
    Promise.all([ensureAssets(LE.project.assetIds(vd)), LE.modules && LE.modules.forDoc ? LE.modules.forDoc(vd) : null]).then(function () {
      var page = vd.pages[clamp(vd.activePage || 0, 0, vd.pages.length - 1)];
      S.preview = { type: 'version', pre: doc(), sel: sel(), version: v };
      S.silent = true;
      setSave('preview');
      replaceDoc(page, false);
      scene.select([]);
      fit();
      E.bar.hidden = false;
      E.bar.className = 'sx-bar is-version';
      E.bar.innerHTML = '<div class="sx-bar-info"><span class="sx-eyebrow">Version preview</span><strong>' + esc(v.label || 'Autosave') + '</strong><small>' + new Date(v.at).toLocaleString() + '</small></div><div class="sx-bar-act"><button type="button" class="btn btn-sm btn-ghost" data-cmd="versionCancel">Cancel</button><button type="button" class="btn btn-sm btn-gold" data-cmd="versionRestore">' + ic('reset') + 'Restore this version</button></div>';
    });
  }
  function restoreVersion() {
    var p = S.preview;
    if (!p || p.type !== 'version') return;
    var v = p.version;
    cancelPreview();
    saveNow().then(function () {
      return LE.project.snapshot(S.project.id, 'Before restoring', { project: S.project, thumb: S.thumbs[S.project.id] });
    }).then(function () { return LE.project.restore(S.project.id, v.id); }).then(function (proj) {
      return startProject(proj, { toast: 'Version restored' });
    }).catch(function (err) { toast((err && err.message) || 'Could not restore.'); });
  }
  function showStart() {
    keepBump();
    E.start.hidden = false;
    root.classList.add('is-start');
    markNoDesign();
    if (scene.pause) scene.pause(true);   /* the start screen covers the canvas: nothing to draw until it goes */
    if (PANELS._start) PANELS._start(ctx, E.start);
    renderToolbar();
  }
  function hideStart() {
    /* The page starts in the start screen's layout (studio/index.html: no rail, no editing actions, so nothing moves when
       the start screen appears); a design opened straight away (the last one, a hand-off) leaves it here. */
    if (E.start.hidden && !root.classList.contains('is-start')) return;
    keepBump();
    E.start.hidden = true;
    root.classList.remove('is-start');
    markNoDesign();
    E.start.innerHTML = '';
    if (scene.pause) scene.pause(false);
    if (S.fitDue) { S.fitDue = false; fitRail(); fitToolbar(); }
  }

  /* Start screen shortcut: "Instagram post from a photo" = pick the photo, and it opens already cropped to that size. */
  function photoTo(w, hh, label) {
    S.pendingSize = { w: w, h: hh, label: label || (w + ' × ' + hh) };
    E.file.dataset.mode = 'size';
    E.file.click();
  }
  function openPhotoSized(files) {
    var ps = S.pendingSize;
    S.pendingSize = null;
    var imgs = files.filter(function (f) { return !f.type || /^image\//.test(f.type); });
    if (!ps || !imgs.length) { addFiles(files); return; }
    cancelPreview();
    return newFromPhoto(imgs[0]).then(function () {
      applySizeNow(ps.w, ps.h, ps.label, { fit: 'cover' });
      toast(ps.label + ' · ' + ps.w + ' × ' + ps.h + '. Your photo fills it', { action: { label: 'Add text', fn: function () { openPanel('text'); } } });
      if (imgs.length > 1) return addFiles(imgs.slice(1));
    }).catch(function (err) { toast((err && err.message) || 'Could not open that file. Use a JPG, PNG or WebP picture.'); });
  }

  /* ---------- First-run guidance (spec §2 #25, §11 WP1) ----------
     One coach mark at most, shown once to a first-time visitor, only on an empty design, anchored to Templates, and never
     while a panel, menu or dialog is open. It does not block anything: a tap anywhere (which still does what it would have
     done) or Esc dismisses it for good. Returning visitors see none. */
  var COACH_KEY = 'le-studio-coach';
  var COACH = [
    { target: function () { return (isPhone() ? E.tabs : E.rail).querySelector('[data-panel-btn="templates"]:not([hidden])'); }, text: function () { return 'Start from a template, or add text, photos and graphics from here.'; } }
  ];
  function coachStep() { var v = lsGet(COACH_KEY, 0); return v === 'done' ? 99 : Number(v) || 0; }
  function coachDone() { lsSet(COACH_KEY, 'done'); hideCoach(); }
  function hideCoach() {
    var n = S.coachEl;
    S.coachEl = null;
    S.coachShown = -1;
    document.removeEventListener('pointerdown', onCoachTap, true);
    document.removeEventListener('keydown', onCoachKey, true);
    if (n) { n.classList.remove('is-on'); setTimeout(function () { n.remove(); }, 200); }
  }
  function onCoachTap() { coachDone(); }
  function onCoachKey(e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'Tab') coachDone(); }
  /* ctx.coach(0) shows the mark if it is due; ctx.coach('off') turns guidance off for good; ctx.coach('hide') clears it now. */
  function coachMark(i) {
    if (i === 'off') { lsSet(COACH_KEY, 'done'); hideCoach(); return; }
    /* Never over agent mode (its banner and activity panel sit where the mark points). */
    if (i === 'hide' || document.documentElement.classList.contains('sxa-on')) { clearTimeout(S.coachWait); if (S.coachEl) hideCoach(); return; }
    if (S.coachEl || coachStep() !== i || !COACH[i] || !S.project || S.editing) return;
    /* only on an empty design, and never over a panel, menu, dialog or toast */
    if (scene.layers().length || S.panel || !E.pop.hidden || !E.modal.hidden || !E.start.hidden) return;
    if (!E.toast.hidden) { clearTimeout(S.coachWait); S.coachWait = setTimeout(function () { coachMark(i); }, 2800); return; }
    var t = COACH[i].target();
    if (!t || !t.offsetParent) return;
    var r = t.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var n = h('<div class="sx-coach" role="status" aria-live="polite"><b>' + esc(COACH[i].text()) + '</b><small>' + esc(say('Click anywhere or press Esc', 'Tap anywhere to continue')) + '</small></div>');
    document.body.appendChild(n);
    var nw = n.offsetWidth, nh = n.offsetHeight;
    if (r.right < 140 && r.height < innerHeight / 2) {
      /* a control in the left rail: the mark sits to its right */
      var yy = clamp(r.top + r.height / 2 - nh / 2, 8, innerHeight - nh - 8);
      n.style.left = Math.round(r.right + 12) + 'px';
      n.style.top = Math.round(yy) + 'px';
      n.style.setProperty('--ay', Math.round(clamp(r.top + r.height / 2 - yy, 14, nh - 14)) + 'px');
      n.classList.add('is-right');
    } else {
      var below = r.top + r.height / 2 < innerHeight / 2;
      var y = below ? r.bottom + 12 : r.top - nh - 12;
      var cx = r.left + r.width / 2;
      var x = clamp(cx - nw / 2, 10, innerWidth - nw - 10);
      n.style.left = Math.round(x) + 'px';
      n.style.top = Math.round(clamp(y, 8, innerHeight - nh - 8)) + 'px';
      n.style.setProperty('--ax', Math.round(clamp(cx - x, 16, nw - 16)) + 'px');
      n.classList.add(below ? 'is-below' : 'is-above');
    }
    S.coachEl = n;
    S.coachShown = i;
    requestAnimationFrame(function () { n.classList.add('is-on'); });
    setTimeout(function () {
      document.addEventListener('pointerdown', onCoachTap, true);
      document.addEventListener('keydown', onCoachKey, true);
    }, 0);
    clearTimeout(S.coachT);
    S.coachT = setTimeout(function () { if (S.coachEl === n) coachDone(); }, 9000);
  }

  /* ---------- Pages ---------- */
  function remapIds(d) {
    var map = {};
    d.layers.forEach(function (l) { map[l.id] = newId('l'); });
    d.layers.forEach(function (l) { l.id = map[l.id]; if (l.groupId) l.groupId = map[l.groupId] || null; });
    return d;
  }
  function addPage(dup) {
    if (!S.project) return;
    syncProject();
    var p = S.project;
    var cur = p.pages[p.activePage];
    var d = dup ? remapIds(clone(cur)) : LE.project.blankPage(cur.width, cur.height, clone(cur.background && cur.background.type === 'color' ? cur.background : { type: 'color', color: '#ffffff' }));
    S.pageThumbs[p.activePage] = artboard(160);
    if (d) delete d.id;   /* a page id names one page; the copy starts without one */
    p.pages.splice(p.activePage + 1, 0, d);
    loadPage(p.activePage + 1);
    markDirty();
  }
  function switchPage(i) {
    if (!S.project || i === S.project.activePage) return;
    syncProject();
    S.pageThumbs[S.project.activePage] = artboard(160);
    loadPage(i);
    markDirty();
  }
  function deletePage(i) {
    var p = S.project;
    if (!p || p.pages.length < 2) { toast('A design needs at least one page.'); return; }
    syncProject();
    p.pages.splice(i, 1);
    S.pageThumbs = {};
    loadPage(Math.min(i, p.pages.length - 1));
    markDirty();
  }

  /* ---------- Adding things ---------- */
  function center() { var d = doc(); return { x: d.width / 2, y: d.height / 2, W: d.width, H: d.height, k: Math.min(d.width, d.height) / 1080 }; }
  /* Where a new thing of w × hh lands when it was clicked, not dropped (spec §7.2, audit #19): beside the selection if there is
     room on the page, otherwise the centre if that is clear, otherwise the clear spot nearest the centre. Never on top of
     text. Returns the centre point. */
  function freeSpot(w, hh) {
    var c = center();
    var pad = 24 * c.k;
    function bx(l) { return { x: l.x, y: l.y, w: l.w, h: l.h }; }
    function over(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
    function rectAt(x, y) { return { x: x - w / 2, y: y - hh / 2, w: w, h: hh }; }
    function fits(x, y) { return x - w / 2 >= 0 && y - hh / 2 >= 0 && x + w / 2 <= c.W && y + hh / 2 <= c.H; }
    var texts = scene.layers().filter(function (l) { return l.type === 'text' && !l.hidden; }).map(bx);
    /* Pictures, shapes and stickers too (not a background that covers most of the page): a clear spot avoids them first. */
    var things = scene.layers().filter(function (l) { return !l.hidden && l.type !== 'group' && l.w * l.h < c.W * c.H * 0.6; }).map(bx);
    var sb = null;
    sel().forEach(function (id) {
      var l = L(id);
      if (!l) return;
      var b = bx(l);
      if (!sb) sb = b; else { var x1 = Math.max(sb.x + sb.w, b.x + b.w), y1 = Math.max(sb.y + sb.h, b.y + b.h); sb.x = Math.min(sb.x, b.x); sb.y = Math.min(sb.y, b.y); sb.w = x1 - sb.x; sb.h = y1 - sb.y; }
    });
    var strict = false;
    function clear(x, y, avoidSel) { var r = rectAt(x, y); return !(strict ? things : texts).some(function (t) { return over(r, t); }) && !(avoidSel && sb && over(r, sb)); }
    function look() {
      if (sb) {
        var cands = [[sb.x + sb.w + pad + w / 2, sb.y + sb.h / 2], [sb.x - pad - w / 2, sb.y + sb.h / 2], [sb.x + sb.w / 2, sb.y + sb.h + pad + hh / 2], [sb.x + sb.w / 2, sb.y - pad - hh / 2]];
        for (var i = 0; i < cands.length; i++) if (fits(cands[i][0], cands[i][1]) && clear(cands[i][0], cands[i][1], true)) return { x: cands[i][0], y: cands[i][1] };
      }
      if (clear(c.x, c.y)) return { x: c.x, y: c.y };
      var best = null, bestD = Infinity;
      for (var gy = 0; gy <= 8; gy++) for (var gx = 0; gx <= 8; gx++) {
        var x = w / 2 + (c.W - w) * gx / 8, y = hh / 2 + (c.H - hh) * gy / 8;
        if (!clear(x, y)) continue;
        var dd = (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y);
        if (dd < bestD) { bestD = dd; best = { x: x, y: y }; }
      }
      return best;
    }
    /* First a spot clear of everything, then one clear of text only, then the centre. */
    strict = true;
    var spot = look();
    strict = false;
    return spot || look() || { x: c.x, y: c.y };
  }
  function textHeight(text, size, lh) { return Math.ceil(String(text).split('\n').length * size * (lh || 1.2) * 1.06 + 4); }
  function addText(spec, at) {
    if (!S.project) newDesign(1080, 1080, 'Untitled design');
    var c = center();
    var size = (spec.size || 48) * c.k;
    var w = Math.min(c.W * 0.86, (spec.w || 760) * c.k);
    var layer = Object.assign({ type: 'text', text: 'Text', font: 'Plus Jakarta Sans', weight: 700, align: 'center', color: '#17131F', lineHeight: 1.2 }, spec, { size: size, w: w });
    if (layer.letterSpacing) layer.letterSpacing *= c.k;
    if (layer.stroke) layer.stroke = Object.assign({}, layer.stroke, { width: layer.stroke.width * c.k });
    if (layer.background) layer.background = Object.assign({}, layer.background, { padding: (layer.background.padding || 8) * c.k });
    if (layer.shadow) layer.shadow = Object.assign({}, layer.shadow, { blur: layer.shadow.blur * c.k, x: layer.shadow.x * c.k, y: layer.shadow.y * c.k });
    layer.h = spec.curve ? w : textHeight(layer.text, size, layer.lineHeight);
    if (!at && !spec.dx && !spec.dy && !S.batchAdd && S.project) at = freeSpot(w, layer.h);   /* clicked, not dropped */
    layer.x = (at ? at.x : c.x) - w / 2 + (spec.dx || 0) * c.k;
    layer.y = (at ? at.y : c.y) - layer.h / 2 + (spec.dy || 0) * c.k;
    delete layer.dx; delete layer.dy;
    /* no colour of its own: black or white, whichever can be read on what is there (templates bring their own colours) */
    if ((!spec.color || spec.autoColor) && !spec.fill && !spec.background && (!S.batchAdd || spec.autoColor)) {
      layer.color = scene.inkAt(layer.x, layer.y, layer.w, layer.h);
      layer.autoColor = true;
    }
    scene.setTool('select');
    var added = scene.add(layer);
    scene._freshText = added && added.id ? added.id : added;
    return added;
  }
  function addLayers(list, opts) {
    opts = opts || {};
    return batch(function () {
      S.batchAdd = list.length > 1;   /* a composition keeps its layout: its parts are placed together, not one by one */
      var ids;
      try { ids = list.map(function (spec) { return spec.type === 'text' ? addText(spec, opts.at) : scene.add(spec); }); } finally { S.batchAdd = false; }
      var gid = opts.group && ids.length > 1 ? scene.group(ids) : null;
      if (gid && opts.name) patch(gid, { name: opts.name });
      scene.select(gid ? [gid] : ids);
      return gid || ids;
    });
  }
  function shapeSpec(id) {
    var list = shapeList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function shapeList() {
    try { if (LE.assets && LE.assets.shapes) { var s = LE.assets.shapes(); if (s && s.length) return s; } } catch (e) {}
    return [{ id: 'rect', name: 'Rectangle', path: function (w, hh) { return 'M0 0H' + w + 'V' + hh + 'H0Z'; } }, { id: 'ellipse', name: 'Circle', path: function (w, hh) { return 'M' + w + ' ' + hh / 2 + 'A' + w / 2 + ' ' + hh / 2 + ' 0 1 1 0 ' + hh / 2 + 'A' + w / 2 + ' ' + hh / 2 + ' 0 1 1 ' + w + ' ' + hh / 2 + 'Z'; } }];
  }
  function isOpenShape(id) {
    var sp = shapeSpec(id);
    return !!(sp && (sp.closed === false || sp.strokeOnly)) || id === 'line' || id === 'dashed-line' || id === 'arc' || id === 'polyline' || id === 'curve';
  }
  function addShape(id, at) {
    if (!S.project) newDesign(1080, 1080, 'Untitled design');
    var c = center();
    var sp = shapeSpec(id) || { id: id, editable: {} };
    var params = {};
    Object.keys(sp.editable || {}).forEach(function (k) { var e = sp.editable[k]; if (e && typeof e.default === 'number') params[k] = e.default; });
    var lineLike = /line|arrow-line|arrow-right|arrow-double|chevron/.test(id) && !/polyline/.test(id);
    var size = c.k * 300;
    var w = lineLike ? size * 1.5 : size, hh = lineLike ? (id === 'line' || id === 'dashed-line' ? size * 0.12 : size * 0.5) : size;
    if (/speech|cloud|cylinder|parallelogram|trapezoid/.test(id)) { w = size * 1.3; hh = size; }
    if (sp.aspect > 0) { var ar = sp.aspect; w = ar >= 1 ? size * Math.min(1.8, ar) : size * ar; hh = ar >= 1 ? w / ar : size; }   /* the shape's own proportions (le-assets.js) */
    if (!at) at = freeSpot(w, hh);
    var layer = { type: 'shape', shape: id, name: sp.name || 'Shape', params: params, x: (at ? at.x : c.x) - w / 2, y: (at ? at.y : c.y) - hh / 2, w: w, h: hh, fill: { type: 'solid', color: '#7457F0' } };
    if (id === 'ring') {
      layer.shape = 'ellipse';
      layer.name = 'Ring';
      layer.fill = { type: 'none' };
      layer.stroke = { width: Math.round(size * 0.1), color: '#7457F0', cap: 'round', join: 'round' };
    } else if (isOpenShape(id)) {
      layer.fill = { type: 'none' };
      layer.stroke = { width: Math.max(3, Math.round(c.k * 8)), color: '#17131F', cap: 'round', join: 'round', dash: id === 'dashed-line' ? [c.k * 24, c.k * 18] : null };
    }
    scene.setTool('select');
    rememberEl({ kind: 'shape', id: id });
    return scene.add(layer);
  }
  function svgAspect(markup) {
    var m = /viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/.exec(markup || '');
    return m ? Number(m[1]) / Number(m[2]) || 1 : 1;
  }
  function addSvg(assetId, at, opts) {
    if (!S.project) newDesign(1080, 1080, 'Untitled design');
    var set = assetId.split(':')[0];
    var markup = '';
    try { markup = (opts && opts.markup) || LE.assets.svg(assetId, opts && opts.svg); } catch (e) { toast('That graphic is still loading.'); return null; }
    if (!markup) { toast('That graphic is still loading.'); return null; }
    var c = center();
    var icon = set === 'lucide' || set === 'phosphor';
    var size = c.k * ((opts && opts.size) || (icon || set === 'withicons' || set === 'qr' ? 220 : 300));   /* opts.size: illustrations (le-illustrations.js) come in bigger */
    var a = svgAspect(markup);
    var w = a >= 1 ? size : size * a, hh = a >= 1 ? size / a : size;
    if (!at) at = freeSpot(w, hh);
    var layer = { type: 'svg', assetId: assetId, svg: markup, name: assetId.split(':')[1].replace(/-/g, ' ').slice(0, 40), x: (at ? at.x : c.x) - w / 2, y: (at ? at.y : c.y) - hh / 2, w: w, h: hh };
    if (icon) { layer.color = (opts && opts.color) || '#17131F'; if (set === 'lucide') layer.strokeWidth = 2; }
    if (opts && opts.name) layer.name = opts.name;
    scene.setTool('select');
    if (!opts || !opts.noRecent) rememberEl({ kind: 'svg', id: assetId });
    var id = scene.add(layer);
    fire('added-svg', id, opts);
    return id;
  }
  function rememberEl(item) {
    var list = lsGet('le-studio-recent-el', []).filter(function (x) { return !(x.kind === item.kind && x.id === item.id); });
    list.unshift(item);
    lsSet('le-studio-recent-el', list.slice(0, 20));   /* Elements › Recently used shows up to 20 */
  }
  function applyMask(maskId) {
    var l = one();
    /* (maskCells: a photo's own choice of puzzle or tile pieces; another frame starts from its own) */
    if (l && l.type === 'image') { patch(l.id, { mask: maskId, maskCells: '', radius: maskId === 'rounded-rectangle' ? Math.min(l.w, l.h) * 0.12 : l.radius }, gesture()); return; }
    var ids = Object.keys(S.project ? S.project.assets : {}).filter(function (id) { return !/^background-/.test((S.project.assets[id] || {}).name || ''); });
    if (!ids.length) { toast('Upload a photo first, then pick a frame.'); pickFiles('add'); return; }
    var id = ids[ids.length - 1];
    var c = center();
    var size = Math.min(c.W, c.H) * 0.5;
    var m = S.mem[id];
    var crop = coverCrop(m.canvas.width, m.canvas.height, null, size, size, null);
    scene.add({ type: 'image', src: id, x: c.x - size / 2, y: c.y - size / 2, w: size, h: size, crop: crop, mask: maskId, name: 'Frame' });
  }
  function setBackground(bg) {
    if (!S.project) return;
    scene.setBackground(bg);
    renderToolbarSoon();
  }
  /* ---------- The page background: what can become it, and taking it away ----------
     A background is doc.background (photo, texture, pattern, gradient) or a page-sized "Background · …" layer made by
     Waves & shapes or Blurry blobs (gen.role 'bg', locked so it is not dragged by accident). */
  function isBgLayer(l) { return !!(l && l.type === 'svg' && l.gen && l.gen.role === 'bg'); }
  function bgLayers() { return scene.layers().filter(isBgLayer); }
  /* What a layer turns into as the page background: 'photo', 'pattern', 'gradient', 'art' (waves, blobs) or 'graphic'
     (any other drawing: icons, illustrations, stickers). null: it cannot be one (text, plain shapes, the background itself). */
  function bgSource(l) {
    if (!l || l.groupId) return null;
    var f = l.fill;
    if (l.type === 'image') return l.src ? 'photo' : null;
    if (l.type === 'shape' && f && typeof f === 'object') {
      if (f.type === 'pattern' && f.pattern) return 'pattern';
      if ((f.type === 'linear' || f.type === 'radial') && f.colors && f.colors.length > 1) return 'gradient';
      if (f.type === 'rich' && f.gradient) return 'gradient';
      return null;
    }
    if (l.type === 'svg') return isBgLayer(l) ? null : l.gen && (l.gen.kind === 'gen' || l.gen.kind === 'blob') ? 'art' : (l.svg || l.assetId) ? 'graphic' : null;
    return null;
  }
  /* Something to take away: anything but a plain colour (a plain colour stays: there is nothing under it). */
  function bgRemovable() {
    if (!S.project) return false;
    var bg = doc().background || {};
    return bg.type === 'image' || bg.type === 'gradient' || !!bg.spec || bgLayers().length > 0;
  }
  function plainOf(bg) {
    bg = bg || {};
    var clear = function (v) { return !v || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(String(v)) || v === 'transparent'; };
    if (bg.type === 'gradient') return '#ffffff';
    if (bg.spec && bg.spec.kind === 'motif' && !clear(bg.spec.bg)) return bg.spec.bg;
    if (bg.spec && bg.spec.kind === 'texture' && !clear(bg.spec.bg)) return bg.spec.bg;
    return clear(bg.color) ? '#ffffff' : bg.color;
  }
  /* Removes the background picture, pattern, gradient or background layer: the page keeps its plain colour. One undo step. */
  function removeBackground() {
    if (!bgRemovable()) return false;
    var bg = doc().background || {}, layersBg = bgLayers().map(function (l) { return l.id; });
    var plain = !(bg.type === 'image' || bg.type === 'gradient' || bg.spec);
    batch(function () {
      if (layersBg.length) scene.remove(layersBg);
      if (!plain) scene.setBackground({ type: 'color', color: plainOf(bg) });
    });
    if (S.baseId && layersBg.indexOf(S.baseId) >= 0) S.baseId = null;
    S.pageBg = false;
    closePop();
    renderToolbar();
    if (S.panel === 'background' || S.panel === 'layers') renderPanel(true);
    toast('Background removed', { action: { label: 'Undo', fn: function () { scene.undo(); } } });
    return true;
  }
  /* The selection is the background layer (Waves & shapes, Blurry blobs): Delete removes the background. */
  function bgSelected(ids) { ids = ids || sel(); return ids.length > 0 && ids.every(function (id) { return isBgLayer(L(id)); }); }
  function setAsBackground(id) {
    var l = typeof id === 'string' ? L(id) : one();
    if (!l || !bgSource(l) || l.locked) return null;
    if (window.LEStudioBackground && LEStudioBackground.fromLayer) return LEStudioBackground.fromLayer(ctx, l.id);
    if (l.type !== 'image') return null;
    batch(function () {
      scene.setBackground({ type: 'image', src: l.src, fit: 'cover', color: '#ffffff' });
      scene.remove([l.id]);
    });
    toast('Set as page background');
    return null;
  }

  /* ---------- Looks (adjust + filter) ---------- */
  function lookSteps(layer) {
    var a = (layer && layer.adjust) || {};
    var steps = [];
    var pack = {};
    ['brightness', 'contrast', 'saturation', 'tint', 'exposure', 'highlights', 'shadows', 'vibrance', 'vignette', 'grain', 'hue'].forEach(function (k) { if (a[k]) pack[k] = a[k]; });
    if (a.warmth || a.temperature) pack.temperature = a.temperature || a.warmth;
    if (Object.keys(pack).length) steps.push({ operation: 'adjust', parameters: pack });
    if (layer && layer.filter && layer.filter.name) steps.push({ operation: 'filter', parameters: { name: layer.filter.name, intensity: layer.filter.intensity == null ? 100 : layer.filter.intensity } });
    if (a.sharpness) steps.push({ operation: 'sharpen', parameters: { amount: a.sharpness } });
    if (a.blur) steps.push({ operation: 'blur', parameters: { radius: a.blur, type: 'gaussian' } });
    return steps;
  }
  function recipeLook(steps) {
    var adjust = {}, filter = null, skipped = [];
    var map = { exposure: 'exposure', brightness: 'brightness', contrast: 'contrast', saturation: 'saturation', vibrance: 'vibrance', temperature: 'warmth', tint: 'tint', hue: 'hue', highlights: 'highlights', shadows: 'shadows' };
    (steps || []).forEach(function (s) {
      var p = s.parameters || {};
      if (map[s.operation]) adjust[map[s.operation]] = (adjust[map[s.operation]] || 0) + Number(p.value || 0);
      else if (s.operation === 'vignette') adjust.vignette = Number(p.amount != null ? p.amount : p.value || 0);
      else if (s.operation === 'grain') adjust.grain = Number(p.amount != null ? p.amount : p.value || 0);
      else if (s.operation === 'sharpness' || s.operation === 'sharpen') adjust.sharpness = Number(p.amount != null ? p.amount : p.value || 0);
      else if (s.operation === 'blur' && (!p.type || p.type === 'gaussian')) adjust.blur = Number(p.radius || 0);
      else if (s.operation === 'filter') filter = { name: p.name, intensity: p.intensity == null ? 100 : p.intensity };
      else if (s.operation === 'adjust' || s.operation === 'levels') {
        Object.keys(p).forEach(function (k) {
          var dest = k === 'temperature' ? 'warmth' : k;
          if (typeof p[k] === 'number' && /^(brightness|contrast|saturation|warmth|tint|exposure|highlights|shadows|vibrance|vignette|grain|hue|sharpness)$/.test(dest)) adjust[dest] = (adjust[dest] || 0) + p[k];
        });
      } else skipped.push(s.label || s.operation);
    });
    Object.keys(adjust).forEach(function (k) { adjust[k] = r3(adjust[k]); });
    return { adjust: adjust, filter: filter, skipped: skipped };
  }
  function compareHold(on) {
    if (on) {
      if (S.preview || !S.project) return;
      var pre = doc();
      var d = clone(pre);
      var any = false;
      d.layers.forEach(function (l) {
        if (l.type !== 'image') return;
        /* Premium looks are entries in l.fx (ids look.*): they are photo edits too. */
        var looks = (l.fx || []).filter(function (e) { return e && /^look\./.test(e.id || ''); });
        if ((l.adjust && Object.keys(l.adjust).some(function (k) { return typeof l.adjust[k] === 'number' && l.adjust[k]; })) || l.filter || l.removeBg || looks.length) any = true;
        l.adjust = {}; l.filter = null; l.removeBg = null;
        if (looks.length) l.fx = l.fx.filter(function (e) { return looks.indexOf(e) < 0; });
      });
      if (!any) { toast('No photo edits to compare yet.'); return; }
      S.preview = { type: 'compare', pre: pre, sel: sel() };
      S.silent = true;
      replaceDoc(d, false);
      root.classList.add('is-comparing');
      E.bar.hidden = false;
      E.bar.className = 'sx-bar is-compare';
      E.bar.innerHTML = '<div class="sx-bar-info"><strong>Original</strong><small>Release to see your edits</small></div>';
    } else if (S.preview && S.preview.type === 'compare') {
      var p = S.preview;
      S.preview = null;
      replaceDoc(p.pre, false);
      S.silent = false;
      if (p.sel) scene.select(p.sel);
      root.classList.remove('is-comparing');
      hideBar();
    }
  }

  /* ---------- Draw ---------- */
  function setDraw(mode) {
    if (!S.project) newDesign(1080, 1080, 'Untitled design');
    S.draw.mode = mode;
    lsSet('le-studio-draw', S.draw);
    S.known = {};
    scene.layers().forEach(function (l) { if (l.type === 'path') S.known[l.id] = 1; });
    scene.setTool(mode);
  }
  function stopDraw() { if (/^(pen|marker|highlighter|eraser)$/.test(scene.tool())) scene.setTool('select'); }
  function styleNewPaths() {
    var t = scene.tool();
    if (!/^(pen|marker|highlighter)$/.test(t)) return;
    scene.layers().forEach(function (l) {
      if (l.type !== 'path' || S.known[l.id]) return;
      S.known[l.id] = 1;
      scene.update(l.id, { color: S.draw.color, width: t === 'highlighter' ? S.draw.width * 3 : t === 'marker' ? S.draw.width * 2 : S.draw.width, smoothing: S.draw.smoothing }, { coalesce: 'pointer' });
    });
  }

  /* ---------- Export ---------- */
  function maxEdge() { return MAX_EDGE[LE.device.tier()] || 8192; }
  var MAX_AREA = { older: 17000000, modern: 48000000, desktop: 120000000 };
  function maxScale() { var d = doc(); return Math.min(4, maxEdge() / Math.max(d.width, d.height), Math.sqrt((MAX_AREA[LE.device.tier()] || 48000000) / (d.width * d.height))); }
  function exportCanvas(o, pageIndex) {
    var p = S.project;
    var scale = Math.min(o.scale || 1, maxScale());
    var transparent = !!o.transparent && o.format !== 'jpeg';
    if (pageIndex == null || pageIndex === p.activePage) return scene.render(scale, { includeBackground: !transparent });
    syncProject();
    return hiddenRender(p.pages[pageIndex], scale, { includeBackground: !transparent });
  }
  function encode(canvas, o) {
    return LE.exportImage(canvas, { format: o.format, quality: o.quality });
  }
  function exportImage(o) {
    o = Object.assign({}, S.exportOpts, o || {});
    if (o.clipboard) o.format = 'png';
    if (!S.project) { toast('Open a photo or start a design first.'); return Promise.resolve(null); }
    var p = S.project;
    var ext = o.format === 'jpeg' ? 'jpg' : o.format;
    var base = safeName(o.name || p.name);
    syncProject();
    if (o.format === 'pdf') return exportPdf(o, base);
    if (o.pages === 'all' && p.pages.length > 1) {
      var files = [];
      var chain = Promise.resolve();
      exportPages().forEach(function (i) {
        chain = chain.then(function () { return exportCanvas(o, i); }).then(function (c) { return encode(c, o); }).then(function (b) { return b.arrayBuffer(); }).then(function (buf) { files.push({ name: base + '-page-' + (i + 1) + '.' + ext, data: new Uint8Array(buf) }); });
      });
      return chain.then(function () {
        var z = LE.zip(files);
        download(z, base + '.zip');
        LE.project.log('exported', p.id, { format: o.format, pages: files.length });
        return z;
      });
    }
    return exportCanvas(o).then(function (c) { return encode(c, o).then(function (blob) { return { blob: blob, canvas: c }; }); }).then(function (r) {
      if (o.clipboard) {
        var png = o.format === 'png' ? Promise.resolve(r.blob) : LE.toBlob(r.canvas, 'image/png');
        return png.then(function (pb) { return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pb })]); }).then(function () { toast('Copied to clipboard'); return r.blob; });
      }
      if (!o.dryRun) {
        download(r.blob, base + '.' + ext);
        if (r.canvas.width < Math.round(doc().width * (o.scale || 1)) - 1) toast('Downloaded at ' + r.canvas.width + ' × ' + r.canvas.height + ' px, the largest this device can export.');
        LE.project.log('exported', p.id, { format: o.format, bytes: r.blob.size, width: r.canvas.width, height: r.canvas.height });
      }
      S.lastExport = { blob: r.blob, width: r.canvas.width, height: r.canvas.height };
      return r.blob;
    }).catch(function (err) { toast((err && err.message) || 'Export failed.'); return null; });
  }
  function exportPdf(o, base) {
    var p = S.project;
    var idx = o.pages === 'all' ? exportPages() : [p.activePage];
    var root = document.documentElement.getAttribute('data-root') || '';
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    var ready = LE.pdf && LE.pdf.fromImages ? Promise.resolve() : LE.lazy(root + 'assets/js/le-pdf.js');
    var canvases = [];
    var chain = Promise.resolve();
    idx.forEach(function (i) {
      chain = chain.then(function () { return exportCanvas({ scale: o.scale, transparent: false, format: 'jpeg' }, i); }).then(function (c) { canvases.push(c); });
    });
    return Promise.all([ready, chain]).then(function () {
      if (!LE.pdf || !LE.pdf.fromImages) throw new Error('PDF export is not available offline yet.');
      return LE.pdf.fromImages(canvases, { pageSize: 'fit', margin: 0, metadata: { title: p.name } });
    }).then(function (bytes) {
      return PANELS._pdfLinks ? PANELS._pdfLinks(bytes, idx.map(function (i) { return p.pages[i]; })) : bytes;   /* links on layers (le-studio-links.js) */
    }).then(function (bytes) {
      var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: 'application/pdf' });
      if (!o.dryRun) {
        download(blob, base + '.pdf');
        LE.project.log('exported', p.id, { format: 'pdf', pages: canvases.length, bytes: blob.size });
      }
      return blob;
    }).catch(function (err) { toast((err && err.message) || 'PDF export failed.'); return null; });
  }
  function estimate(o) {
    o = Object.assign({}, S.exportOpts, o || {});
    if (o.format === 'pdf') o = Object.assign({}, o, { format: 'jpeg' });
    var d = doc();
    var scale = Math.min(o.scale || 1, maxScale());
    var W = Math.round(d.width * scale), H = Math.round(d.height * scale);
    var a = artboard(720);
    if (!a) return Promise.resolve({ width: W, height: H, bytes: null });
    if (o.transparent && o.format !== 'jpeg') {
      var bgc = d.background;
      if (!bgc || bgc.type === 'color') { void 0; }
    }
    return LE.exportImage(a, { format: o.format, quality: o.quality }).then(function (b) {
      var ratio = (W * H) / (a.width * a.height);
      var k = o.format === 'png' ? Math.pow(ratio, 0.93) : Math.pow(ratio, 0.86);
      return { width: W, height: H, bytes: Math.round(b.size * k) };
    }).catch(function () { return { width: W, height: H, bytes: null }; });
  }

  /* ---------- Commands ---------- */
  /* A command that answers with a promise is followed on the control that was pressed (le-feedback.js): busy, then done or failed. */
  function cmd(name, el, e) {
    var r = cmd0(name, el, e);
    if (r && typeof r.then === 'function' && window.LE && LE.fb) LE.fb.track(r, el);
    return r;
  }
  function cmd0(name, el, e) {
    var arg = '';
    var i = name.indexOf(':');
    if (i > 0) { arg = name.slice(i + 1); name = name.slice(0, i); }
    if (!/^(openPanel|closePanel|panelBack|pinPanel)$/.test(name)) keepBump();   /* a command may change what a kept panel was built from */
    if (name === 'trustPanel' && el && el.id === 'sx-save') {   /* the save status explains where work is kept first, then links to the privacy proof */
      try { localStorage.setItem('le-saveinfo-seen', '1'); } catch (er) { /* the note is optional */ }
      var tt = window.IT && IT.tt ? IT.tt : function (k, en) { return en; }, te = function (k, en) { var v = tt(k, en); return v === en ? en : esc(v); };
      openPop(el, '<div class="sx-note-pop"><p>' + te('saveinfo.body', 'Your work is kept in this browser on this device. It is not uploaded. Clearing this browser&#39;s data removes it.') + '</p><div class="sx-menu">' +
        '<button type="button" data-cmd="exportProject"' + (S.project ? '' : ' disabled') + '>' + te('btn.saveBackup', 'Save a backup file') + '</button><button type="button" data-cmd="importProject">' + te('btn.openBackup', 'Open a backup') + '</button>' +
        '<button type="button" data-cmd="trustPanel">' + te('saveinfo.seeSent', 'See what this page has sent') + '</button></div></div>', { title: tt('saveinfo.title', 'Where is my work kept?'), cls: 'sx-pop-saveinfo' });
      return;
    }
    var ids = sel();
    var l = ids.length === 1 ? L(ids[0]) : null;
    switch (name) {
      case 'undo': closePop(); scene.undo(); break;
      case 'redo': closePop(); scene.redo(); break;
      case 'export': closePop(); openPanel('export'); break;
      case 'closePanel': closePanel(); break;
      case 'panelBack': if (S.panelOpts.back) openPanel(S.panelOpts.back, S.panelOpts.backOpts); break;
      case 'fileMenu': appMenu(el); break;   /* the logo's app menu (the old File menu's name) */
      case 'titleMenu': titleMenu(el); break;
      case 'renameDesign': closePop({ keepFocus: true }); (function () { var n = byId('sx-name'); if (n) { n.focus(); n.select(); } })(); break;
      case 'duplicateDesign': closePop(); duplicateDesign(); break;
      case 'share': closePop(); shareDesign(); break;
      case 'history': closePop(); openPanel('history'); break;
      case 'settings': closePop(); openPanel('settings'); break;
      case 'shortcuts': closePop(); shortcuts(); break;
      case 'welcome': closePop(); if (window.LEWelcome) LEWelcome.open({ from: 'menu' }); break;   /* the first-run welcome (le-welcome.js) */
      case 'fit': closePop(); fit(); break;
      case 'zoomIn': S.fitting = true; scene.zoomTo(scene.zoom() * 1.25); S.fitting = false; S.autoFit = false; break;
      case 'zoomOut': S.fitting = true; scene.zoomTo(scene.zoom() / 1.25); S.fitting = false; S.autoFit = false; break;
      case 'zoomMenu': zoomMenu(el); break;
      case 'zoomTo': if (arg === 'fit') fit(); else { S.fitting = true; scene.zoomTo(Number(arg)); S.fitting = false; S.autoFit = false; } closePop(); break;
      case 'layers': openPanel('layers', { tab: 'layers' }); break;
      case 'pages': if (PANELS._cmds && PANELS._cmds.pages) PANELS._cmds.pages(ctx, arg, el, e); else pagesMenu(el); break;   /* the page strip (le-studio-pages.js) */
      case 'resize': closePop(); openPanel('design', { tab: 'sizes' }); break;
      case 'addPhoto': pickFiles('add'); break;
      case 'addText': openPanel('text'); break;
      case 'elements': openPanel('elements'); break;
      case 'pageBg':
        colorPop(el, { value: doc().background.type === 'gradient' ? { type: doc().background.kind === 'radial' ? 'radial' : 'linear', colors: doc().background.colors, angle: doc().background.angle } : doc().background.color, gradient: true, title: 'Background', onChange: function (v, k) {
          void k;
          if (typeof v === 'string') setBackground({ type: 'color', color: v });
          else if (v && v.colors) setBackground({ type: 'gradient', kind: v.type === 'radial' ? 'radial' : 'linear', colors: v.colors, angle: v.angle || 0 });
        } });
        break;
      case 'dup': if (E.pop.contains(el)) closePop(); if (ids.length) scene.duplicate(ids); break;
      case 'miniGrip': break;
      case 'miniHide': lsSet('le-studio-mini-off', true); placeMini(); toast('Floating bar hidden. Show it again from the More menu.'); break;
      case 'miniShow': lsSet('le-studio-mini-off', false); S.miniShift = null; closePop(); placeMini(); break;
      case 'selSame': selectSame(arg); closePop(); break;
      case 'del': if (bgSelected(ids)) { removeBackground(); break; } if (ids.length) scene.remove(ids.filter(function (id) { var x = L(id); return x && !x.locked; })); closePop(); break;
      case 'bgRemove': closePop(); removeBackground(); break;
      case 'lock': if (E.pop.contains(el)) closePop(); ids.forEach(function (id) { scene.lock(id, true); }); renderToolbar(); placeMini(); break;
      case 'unlock': if (E.pop.contains(el)) closePop(); ids.forEach(function (id) { scene.lock(id, false); }); renderToolbar(); placeMini(); break;
      case 'flipMenu':
        openPop(el, '<div class="sx-menu"><button type="button" data-cmd="flipH">' + ic('flip') + 'Flip horizontal</button><button type="button" data-cmd="flipV">' + ic('flipV') + 'Flip vertical</button><button type="button" data-cmd="rot90">' + ic('rotate') + 'Rotate 90°</button></div>', { cls: 'sx-pop-menu' });
        break;
      case 'flipH': ids.forEach(function (id) { var x = L(id); patch(id, { flipX: !x.flipX }); }); closePop(); break;
      case 'flipV': ids.forEach(function (id) { var x = L(id); patch(id, { flipY: !x.flipY }); }); closePop(); break;
      case 'rot90': ids.forEach(function (id) { var x = L(id); patch(id, { rotation: ((x.rotation || 0) + 90) % 360 }); }); closePop(); break;
      case 'crop': if (S.tool === 'crop') { scene.setTool('select'); break; } if (l && l.type === 'image') startCrop(l.id); break;   /* a second click leaves */
      case 'cropDone': scene.setTool('select'); break;
      case 'cropCancel': keyEvent('Escape'); break;
      case 'cropReset': cropRatio(null, true); break;
      case 'ratio': cropRatio(arg === 'free' ? null : Number(arg)); break;
      case 'replace': openReplace(); break;
      case 'adjust': openPanel('adjust'); break;
      case 'editPhoto': closePop(); editPhoto(); break;   /* the toolbar's Edit photo: the home of every photo tool */
      case 'editPagePhoto': closePop(); var pp = pagePhoto(); if (pp) editPhoto(pp); break;   /* nothing selected: the photo of this page */
      case 'photoPage': closePop(); editPhoto(null, { page: arg }); break;   /* a page of Edit photo (adjust, filters, looks, effects, plain) */
      case 'filters': openPanel('filters'); break;
      case 'effects': openPanel('effects'); break;
      case 'edit': openPanel('edit'); break;
      case 'position': positionPop(el); break;
      case 'positionPanel': closePop(); openPanel('layers', { tab: 'arrange' }); break;
      case 'font': openPanel('fonts'); break;
      case 'opacity': opacityPop(el); break;
      case 'corners': cornersPop(el); break;
      case 'editText': closePop(); if (l && l.type === 'text') startTextEdit(l.id); break;
      case 'more': moreMenu(el); break;
      case 'group': if (ids.length > 1) scene.group(ids); break;
      case 'ungroup': if (l) scene.ungroup(l.id); break;
      case 'alignMenu': alignMenu(el); break;
      case 'align2': scene.align(ids, arg, ids.length > 1 ? 'selection' : 'page'); closePop(); break;
      case 'alignPage': scene.align(ids, arg, 'page'); break;
      case 'dist': scene.distribute(ids, arg); closePop(); break;
      case 'order': ids.forEach(function (id) { scene.order(id, arg); }); closePop(); break;
      case 'setBg': setAsBackground(); closePop(); break;
      case 'resetLayer': resetLayer(l); closePop(); break;
      case 'removeBg': closePop(); editPhoto(null, { page: 'plain' }); break;   /* plain-colour removal: a page of Edit photo, not the page background */
      case 'size': if (l && l.type === 'text') patch(ids, { size: Math.max(4, Math.round(l.size * (arg === '+' ? 1.1 : 1 / 1.1))) }, 'size' + S.gesture); renderToolbarSoon(); break;
      case 'textColor': colorPop(el, { value: l.fill || l.color, gradient: true, title: 'Text colour', onChange: function (v, k) { if (typeof v === 'string') patch(ids, { color: v, fill: null }, k); else if (v && v.colors) patch(ids, { fill: { type: v.type, colors: v.colors, angle: v.angle || 0 }, color: v.colors[0] }, k); renderToolbarSoon(); } }); break;
      case 'bold': patch(ids, { weight: (l.weight || 400) >= 600 ? 400 : 700 }); renderToolbar(); break;
      case 'italic': patch(ids, { italic: !l.italic }); renderToolbar(); break;
      case 'underline': patch(ids, { underline: !l.underline }); renderToolbar(); break;
      case 'strike': patch(ids, { strike: !l.strike }); renderToolbar(); break;
      case 'upper': patch(ids, { uppercase: !l.uppercase }); renderToolbar(); break;
      case 'align': patch(ids, { align: l.align === 'left' ? 'center' : l.align === 'center' ? 'right' : 'left' }); renderToolbar(); break;
      case 'list': toggleList(l); break;
      case 'spacing': spacingPop(el, l); break;
      case 'fill': if (!l) l = L(ids[0]); if (!l) break; colorPop(el, { value: l.fill, gradient: true, none: true, title: 'Fill', onChange: function (v, k) { patch(ids.filter(function (id) { var x = L(id); return x && x.type === 'shape'; }), { fill: typeof v === 'string' ? { type: 'solid', color: v } : v }, k); renderToolbarSoon(); } }); break;
      case 'stroke': if (!l) l = L(ids[0]); if (l) strokePop(el, l); break;
      case 'svgColor': colorPop(el, { value: l.color, title: 'Icon color', onChange: function (v, k) { patch(ids, { color: v }, k); renderToolbarSoon(); } }); break;
      case 'pathColor': colorPop(el, { value: l.color, title: 'Ink color', onChange: function (v, k) { patch(ids, { color: v }, k); renderToolbarSoon(); } }); break;
      case 'drawMode': if (S.tool === arg && el && el.closest && el.closest('#sx-tool')) { cmd('drawDone'); break; } setDraw(arg); renderToolbar(); if (S.panel === 'draw') renderPanel(true); break;
      case 'drawColor': colorPop(el, { value: S.draw.color, title: 'Pen color', onChange: function (v) { S.draw.color = v; lsSet('le-studio-draw', S.draw); renderToolbarSoon(); if (S.panel === 'draw') renderPanel(true); } }); break;
      case 'drawDone': scene.setTool('select'); if (S.panel === 'draw') closePanel(); break;
      case 'compareHold': break;
      case 'sizeUse': commitSize(); break;
      case 'sizeCancel': cancelPreview(); break;
      case 'versionRestore': restoreVersion(); break;
      case 'yourDesigns': openPanel('projects'); break;
      case 'versionCancel': cancelPreview(); break;
      case 'newDesign': closePop(); flushSave(); releaseUrls(); releasePhotosSoon(); S.project = null; scene.load(LE.Scene.blank(1080, 1080)); renderHead(); showStart(); break;
      case 'openPhoto': closePop(); pickFiles('add'); break;
      case 'importProject': closePop(); pickFiles('project'); break;
      case 'exportProject': closePop(); exportProject(); break;
      case 'openDesignFile': case 'saveDesignFile': case 'shareTemplate': closePop(); if (LE.design) LE.design.studioCmd(ctx, name); break;
      case 'checkpoint': closePop(); checkpoint(); break;
      case 'projects': closePop(); openPanel('projects'); break;
      /* ctx.addPage / ctx.deletePage: the pages module (le-studio-pages.js) puts its undoable versions there */
      case 'addPage': closePop(); ctx.addPage(false); break;
      case 'dupPage': closePop(); ctx.addPage(true); break;
      case 'delPage': closePop(); ctx.deletePage(S.project.activePage); break;
      case 'page': closePop(); switchPage(Number(arg)); break;
      case 'replaceAll': closePop(); openPanel('replace'); break;
      case 'pagesPanel': closePop(); openPanel('pages'); break;
      case 'brandKit': closePop(); openPanel('brand'); break;
      case 'openPanel': closePop(); openPanel(arg); break;
      case 'pinPanel': pinPanel(); break;
      case 'tool': closePop(); openTool(arg); break;
      case 'railMore': railMoreMenu(el); break;
      case 'tbMore': tbMoreMenu(el); break;
      case 'textDone': if (scene._commitEdit) scene._commitEdit(true); else keyEvent('Escape'); break;
      default:
        if (name === 'rawOpen' || name === 'hdrMerge' || name === 'rawLicence') closePop();
        if (PANELS._cmds && PANELS._cmds[name]) return PANELS._cmds[name](ctx, arg, el, e);
        else if (PANELS._cmd) PANELS._cmd(ctx, name, arg, el, e);
    }
  }
  function resetLayer(l) {
    if (!l) return;
    var p = { opacity: 1, blend: 'source-over', shadow: null, rotation: 0, flipX: false, flipY: false };
    if (l.type === 'image') Object.assign(p, { adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, exposure: 0, highlights: 0, shadows: 0, vibrance: 0, sharpness: 0, blur: 0, vignette: 0, grain: 0, hue: 0 }, filter: null, removeBg: null, radius: 0, border: null, mask: 'none' });
    patch(l.id, p);
    toast('Layer reset, original kept');
  }
  function cropRatio(r, reset) {
    var l = one();
    if (!l || l.type !== 'image') return;
    var wasCrop = scene.tool() === 'crop';
    /* Picking a shape inside crop mode stays part of the same crop: one undo step for the whole crop. */
    var keepSnap = wasCrop && scene._crop ? scene._crop.snap : null, keepLen = scene._hist ? scene._hist.undo.length : 0;
    var rejoin = function () {
      if (!keepSnap || !scene._crop || !scene._hist) return;
      scene._crop.snap = keepSnap;
      scene._hist.undo.length = Math.min(scene._hist.undo.length, keepLen);
      scene._emit('history', scene._histInfo());
    };
    if (wasCrop) scene.setTool('select');
    l = L(l.id);
    var m = S.mem[l.src];
    if (!m) return;
    var iw = m.canvas.width, ih = m.canvas.height;
    var c = l.crop || { x: 0, y: 0, w: 1, h: 1 };
    var cx = l.x + l.w / 2, cy = l.y + l.h / 2;
    var next, w = l.w, hh = l.h;
    if (reset) {
      next = { x: 0, y: 0, w: 1, h: 1 };
      var k = Math.sqrt((l.w * l.h) / (iw * c.w * ih * c.h)) || 1;
      w = iw * k; hh = ih * k;
    } else if (r) {
      var pw = c.w * iw, ph = c.h * ih;
      var nw = pw, nh = ph;
      if (pw / ph > r) nw = ph * r; else nh = pw / r;
      next = { x: clamp(c.x + (c.w - nw / iw) / 2, 0, 1 - nw / iw), y: clamp(c.y + (c.h - nh / ih) / 2, 0, 1 - nh / ih), w: nw / iw, h: nh / ih };
      hh = w / r;
      /* Never wider or taller than the page, and for the base photo never bigger than the frame it has now. */
      var kf = Math.min(1, doc().width / w, doc().height / hh);
      if (l.id === S.baseId) kf = Math.min(kf, l.w / w, l.h / hh);
      w *= kf; hh *= kf;
      cx = clamp(cx, w / 2, Math.max(w / 2, doc().width - w / 2));
      cy = clamp(cy, hh / 2, Math.max(hh / 2, doc().height - hh / 2));
    } else { if (wasCrop) { startCrop(l.id); rejoin(); } return; }
    patch(l.id, { crop: { x: r6(next.x), y: r6(next.y), w: r6(next.w), h: r6(next.h) }, w: w, h: hh, x: cx - w / 2, y: cy - hh / 2 });
    if (l.id === S.baseId) { studio().baseRegion = clone(L(l.id).crop); studio().anchor = null; }
    if (wasCrop) { startCrop(l.id); rejoin(); }
  }
  function toggleList(l) {
    if (!l) return;
    var lines = String(l.text || '').split('\n');
    var on = lines.every(function (x) { return /^• /.test(x) || !x; });
    var next = lines.map(function (x) { return on ? x.replace(/^• /, '') : (x && !/^• /.test(x) ? '• ' + x : x); }).join('\n');
    patch(l.id, { text: next, align: on ? l.align : 'left' });
  }
  function opacityPop(el) {
    var ids = sel();
    if (!ids.length) return;
    var l = L(ids[0]);
    var body = h('<div class="sx-pop-pad"></div>');
    body.appendChild(ui.slider({ label: 'Transparency', min: 0, max: 100, value: Math.round((l.opacity == null ? 1 : l.opacity) * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, k) { patch(ids, { opacity: v / 100 }, k); } }));
    openPop(el, body, { title: 'Transparency' });
  }
  /* Corner radius of a box shape, as a share of its short side; a plain rectangle becomes a rounded one (one shape kind). */
  function cornersPop(el) {
    var ids = sel().filter(function (id) { var x = L(id); return x && x.type === 'shape' && (x.shape === 'rect' || x.shape === 'rounded-rect'); });
    if (!ids.length) return;
    var l = L(ids[0]);
    var r0 = l.shape === 'rect' ? 0 : (l.params && l.params.radius != null ? l.params.radius : l.radius || Math.min(l.w, l.h) * 0.16);
    var body = h('<div class="sx-pop-pad"></div>');
    body.appendChild(ui.slider({ label: 'Corner radius', min: 0, max: 50, value: Math.round(r0 / Math.min(l.w, l.h) * 100), reset: 0, fmt: function (v) { return v + '%'; }, onInput: function (v, k) {
      ids.forEach(function (id) { var x = L(id); var r = v / 100 * Math.min(x.w, x.h); scene.update(id, { shape: 'rounded-rect', radius: r, params: Object.assign({}, x.params, { radius: r }) }, { coalesce: k }); });
    } }));
    openPop(el, body, { title: 'Corners' });
  }
  function spacingPop(el, l) {
    var ids = sel();
    var body = h('<div class="sx-pop-pad"></div>');
    body.appendChild(ui.slider({ label: 'Letter spacing', min: -10, max: 60, value: Math.round((l.letterSpacing || 0) / (l.size || 48) * 100), fmt: function (v) { return v; }, onInput: function (v, k) { patch(ids, { letterSpacing: v / 100 * l.size }, k); } }));
    body.appendChild(ui.slider({ label: 'Line height', min: 70, max: 250, value: Math.round((l.lineHeight || 1.2) * 100), reset: 120, fmt: function (v) { return (v / 100).toFixed(2); }, onInput: function (v, k) { patch(ids, { lineHeight: v / 100 }, k); } }));
    openPop(el, body, { title: 'Spacing' });
  }
  function strokePop(el, l) {
    var ids = sel().filter(function (id) { var x = L(id); return x && x.type === 'shape'; });
    var body = h('<div class="sx-pop-pad"></div>');
    var st = l.stroke || { width: 0, color: '#17131F' };
    /* The swatch follows the border as it is now (this popover, the panel, undo); the picker opens on that colour. */
    var liveColor = function () { var x = L(l.id); return (x && x.stroke && x.stroke.color) || st.color || '#17131F'; };
    var sw = ui.swatchBtn(liveColor, 'Border color', function (b) {
      colorPop(b, { value: liveColor(), title: 'Border color', onChange: function (v, k) {
        var cur = (L(l.id) && L(l.id).stroke) || st;
        st = Object.assign({}, cur, { color: v }); if (!st.width) st.width = 4;
        patch(ids, { stroke: st }, k);
        renderToolbarSoon();
      } });
    });
    body.appendChild(ui.seg([['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']], !st.dash ? 'solid' : st.dash[0] > st.width * 1.5 ? 'dash' : 'dot', function (v) {
      var w = st.width || 4;
      st = Object.assign({}, st, { width: w, dash: v === 'solid' ? null : v === 'dash' ? [w * 3, w * 2] : [0.01, w * 2], cap: v === 'dot' ? 'round' : st.cap || 'round' });
      patch(ids, { stroke: st }, gesture());
    }));
    body.appendChild(ui.slider({ label: 'Border weight', min: 0, max: 80, value: Math.round(st.width || 0), onInput: function (v, k) { st = Object.assign({}, st, { width: v }); if (st.dash) st.dash = st.dash[0] < 1 ? [0.01, v * 2] : [v * 3, v * 2]; patch(ids, { stroke: v ? st : null }, k); } }));
    body.appendChild(sw);
    openPop(el, body, { title: 'Border' });
  }
  function alignMenu(el) {
    var many = sel().length > 1;
    openPop(el, '<div class="sx-align-grid">' +
      [['left', 'alL', 'Left'], ['center', 'alC', 'Center'], ['right', 'alR', 'Right'], ['top', 'alT', 'Top'], ['middle', 'alM', 'Middle'], ['bottom', 'alB', 'Bottom']].map(function (a) {
        return '<button type="button" data-cmd="align2:' + a[0] + '">' + ic(a[1]) + '<span>' + a[2] + '</span></button>';
      }).join('') + (sel().length > 2 ? '<button type="button" data-cmd="dist:h">' + ic('distH') + '<span>Space evenly ↔</span></button><button type="button" data-cmd="dist:v">' + ic('distV') + '<span>Space evenly ↕</span></button>' : '') + '</div><p class="sx-note">' + (many ? 'Aligns to the selection.' : 'Aligns to the page.') + '</p>', { title: 'Align', cls: 'sx-pop-menu' });
  }
  /* Select every layer with the same colour (fill of a shape, colour of text) or the same font and weight. */
  function colourOf(l) { return String(l.type === 'text' ? (l.color || '') : (l.fill && l.fill.color) || '').toLowerCase(); }
  function selectSame(how) {
    var l = one(); if (!l) return;
    var ids = scene.layers().filter(function (x) {
      if (x.locked || x.visible === false) return false;
      if (how === 'font') return x.type === 'text' && x.font === l.font && (x.weight || 400) === (l.weight || 400);
      return (x.type === 'shape' || x.type === 'text') && colourOf(x) && colourOf(x) === colourOf(l);
    }).map(function (x) { return x.id; });
    scene.select(ids);
    toast(ids.length + ' layer' + (ids.length === 1 ? '' : 's') + ' selected.');
  }
  function orderItems() {
    return [{ cmd: 'order:front', icon: 'front', label: 'Bring to front' }, { cmd: 'order:forward', icon: 'front', label: 'Bring forward', kbd: ']' },
      { cmd: 'order:backward', icon: 'back2', label: 'Send backward', kbd: '[' }, { cmd: 'order:back', icon: 'back2', label: 'Send to back' }];
  }
  function orderHtml() { return orderItems().map(actionHtml).join(''); }
  /* ---------- The action registry (round 4) ----------
     One list of what can be done to the selection (or, with nothing selected, to the page). The mini bar's More, the phone
     toolbar's More and the right-click menu (le-studio-ctxmenu.js, ctx.actions) all draw from it, so they never drift.
     A group is { id, label, items }; an item is { cmd, icon, label, kbd, danger, disabled, checked,
       pop: opens a popover (in More it re-anchors on the More button),
       sub: [items] (a submenu in the right-click menu; More lists them in place unless the item has its own cmd),
       ctx: only in the right-click menu, obj: an object action (More shows these only when the mini bar is not on screen) }. */
  function objectActions(ids) {
    ids = ids || sel();
    var groups = [];
    function g(id, label, items) { items = items.filter(Boolean); if (items.length) groups.push({ id: id, label: label, items: items }); }
    var clip = !!(scene._clipboard && scene._clipboard.length);
    if (!ids.length) {
      if (!S.project) return groups;
      g('edit', 'Edit', [{ cmd: 'paste', icon: 'paste', label: 'Paste', kbd: 'Ctrl V', disabled: !clip }, { cmd: 'selectAll', icon: 'selectAll', label: 'Select all', kbd: 'Ctrl A', disabled: !scene.layers().length }]);
      g('page', 'Page', [{ cmd: 'pageBg', icon: 'background', label: 'Background colour…', pop: true }, bgRemovable() ? { cmd: 'bgRemove', icon: 'trash', label: 'Remove background', kbd: 'Del' } : null, { cmd: 'addPage', icon: 'plus', label: 'Add page' },
        { cmd: 'replaceAll', icon: 'swap', label: 'Swap colours & fonts…' }, { cmd: 'findText', icon: 'search', label: 'Find and replace text…', kbd: 'Ctrl H' }, { cmd: 'fit', icon: 'fit', label: 'Fit to screen', kbd: 'Ctrl 0' }]);
      return groups;
    }
    var l = ids.length === 1 ? L(ids[0]) : null;
    var t = l ? l.type : 'multi';
    var lk = ids.every(function (id) { var x = L(id); return x && x.locked; });
    var aligns = [['left', 'alL', 'Left'], ['center', 'alC', 'Centre'], ['right', 'alR', 'Right'], ['top', 'alT', 'Top'], ['middle', 'alM', 'Middle'], ['bottom', 'alB', 'Bottom']].map(function (a) { return { cmd: 'align2:' + a[0], icon: a[1], label: a[2] }; });
    if (ids.length > 2) aligns.push({ cmd: 'dist:h', icon: 'distH', label: 'Space evenly across' }, { cmd: 'dist:v', icon: 'distV', label: 'Space evenly down' });
    g('edit', 'Edit', [
      { cmd: 'cut', icon: 'cut', label: 'Cut', kbd: 'Ctrl X', ctx: true, disabled: lk },
      { cmd: 'copy', icon: 'copy', label: 'Copy', kbd: 'Ctrl C', ctx: true },
      { cmd: 'paste', icon: 'paste', label: 'Paste', kbd: 'Ctrl V', ctx: true, disabled: !clip },
      { cmd: 'dup', icon: 'copy', label: 'Duplicate', kbd: 'Ctrl D', obj: true }
    ]);
    if (t === 'text') g('text', 'Text', [{ cmd: 'editText', icon: 'text', label: 'Edit text', kbd: 'Enter' }, { cmd: 'suggestFor', icon: 'sparkle', label: 'Suggestions for this text', ctx: true }]);   /* le-recommend.js */
    /* A photo: Edit photo (the home of every photo tool) and its tools one level down, so a right-click reaches all of them. */
    if (t === 'image') g('photo', 'Photo', [{ cmd: 'editPhoto', icon: 'adjust', label: 'Edit photo', ctx: true },
      { icon: 'sparkle', label: 'Photo tools', ctx: true, sub: [
        { cmd: 'cutout', icon: 'wand', label: l.cutout ? 'Cut-out options' : 'Remove background' }, { cmd: 'photoPage:adjust', icon: 'adjust', label: 'Adjust' },
        { cmd: 'photoPage:filters', icon: 'filters', label: 'Filters' }, { cmd: 'photoPage:looks', icon: 'recipes', label: 'Looks' },
        { cmd: 'photoPage:effects', icon: 'sparkle', label: 'Effects' }, { cmd: 'crop', icon: 'crop', label: 'Crop' },
        { cmd: 'eraseObjects', icon: 'eraser', label: 'Remove objects' }, { cmd: 'enhancePhoto', icon: 'wand', label: 'Enhance photo' },
        { cmd: 'tool:upscale', icon: 'upscale', label: 'Upscale' }, { cmd: 'photoTextBehind', icon: 'text', label: 'Text behind subject' },
        { cmd: 'redactStart', icon: 'shield', label: 'Hide parts' }] },
      { cmd: 'replace', icon: 'replace', label: (l.slot || !l.src) ? 'Replace photo' : 'Replace…', ctx: true }, l.src ? { cmd: 'setBg', icon: 'background', label: 'Set as background', disabled: lk } : null,
      { cmd: 'removeBg', icon: 'pipette', label: 'Remove a plain colour' }, { cmd: 'resetLayer', icon: 'reset', label: 'Reset edits' }, { cmd: 'tool:metadata', icon: 'metadata', label: 'Photo details' }]);
    /* Patterns, gradients, waves, blobs, icons, illustrations and stickers become the page background the same way. */
    var bgBg = l && t !== 'image' && bgSource(l);
    if (bgBg) g('bg', 'Background', [{ cmd: 'setBg', icon: 'background', label: 'Set as background', disabled: lk }]);
    var bgSel = bgSelected(ids);
    g('arrange', 'Arrange', [
      { icon: 'front', label: 'Order', sub: orderItems() },
      { cmd: 'alignMenu', icon: 'alC', label: ids.length > 1 ? 'Align' : 'Align to page', sub: aligns, pop: true }
    ]);
    g('object', 'Object', [
      ids.length > 1 ? { cmd: 'group', icon: 'group', label: 'Group', kbd: 'Ctrl G' } : null,
      t === 'group' ? { cmd: 'ungroup', icon: 'ungroup', label: 'Ungroup', kbd: 'Ctrl Shift G' } : null,
      { icon: 'flip', label: 'Flip and rotate', ctx: true, sub: [{ cmd: 'flipH', icon: 'flip', label: 'Flip horizontal' }, { cmd: 'flipV', icon: 'flipV', label: 'Flip vertical' }, { cmd: 'rot90', icon: 'rotate', label: 'Rotate 90°' }] },
      { cmd: 'opacity', icon: 'opacity', label: 'Transparency…', ctx: true, pop: true }
    ]);
    g('style', 'Style', [
      t !== 'multi' && t !== 'group' ? { cmd: 'copyStyle', icon: 'brush', label: S.painterArmed ? 'Stop pasting style' : 'Copy style', kbd: 'Ctrl Alt C', pop: true } : null,
      S.painter ? { cmd: 'pasteStyle', icon: 'brush', label: 'Paste style', kbd: 'Ctrl Alt V' } : null
    ]);
    var linked = ids.some(function (id) { var x = L(id); return !!(x && x.link); });   /* le-studio-links.js */
    g('link', 'Link', [{ cmd: 'link', icon: 'link', label: linked ? 'Edit link…' : 'Link…', kbd: 'Ctrl K', pop: true, disabled: lk }, linked && !lk ? { cmd: 'unlink', icon: 'unlink', label: 'Remove link' } : null]);
    g('motion', 'Animate', [{ cmd: 'animate', icon: 'animate', label: 'Animate…' }]);   /* le-studio-animate.js */
    g('lock', 'Lock', [{ cmd: lk ? 'unlock' : 'lock', icon: lk ? 'unlock' : 'lock', label: lk ? 'Unlock' : 'Lock', obj: true, checked: lk }]);
    g('select', 'Select', [
      t === 'shape' || t === 'text' ? { cmd: 'selSame:fill', icon: 'layers', label: 'Select same colour' } : null,
      t === 'text' ? { cmd: 'selSame:font', icon: 'text', label: 'Select same font' } : null,
      lsGet('le-studio-mini-off', false) ? { cmd: 'miniShow', icon: 'eye', label: 'Show the floating bar' } : null
    ]);
    /* The background layer is locked so it is not dragged by accident, not to keep it: it is removed as the background. */
    g('delete', '', [bgSel ? { cmd: 'bgRemove', icon: 'trash', label: 'Remove background', kbd: 'Del', danger: true, obj: true }
      : { cmd: 'del', icon: 'trash', label: 'Delete', kbd: 'Del', danger: true, obj: true, disabled: lk }]);
    return groups;
  }
  function actionHtml(it) {
    return '<button type="button" data-cmd="' + esc(it.cmd) + '"' + (it.pop ? ' data-from-more' : '') + (it.danger ? ' class="is-danger"' : '') + (it.disabled ? ' disabled' : '') + '>' + ic(it.icon) + esc(it.label) + (it.kbd ? kbd(it.kbd) : '') + '</button>';
  }
  /* The object menu: the mini bar's More (and, on a phone, the toolbar's More, which lists what did not fit first and ends
     with Duplicate, Lock and Delete because a phone has no mini bar). Drawn from the registry above. */
  function moreMenu(el) {
    var ids = sel();
    var fromTool = !!(el && el.closest && el.closest('#sx-tool'));
    var extra = fromTool ? overflowHtml() + extrasHtml() : '';
    var objs = fromTool || !miniShown();
    var parts = [], tail = '';
    objectActions(ids).forEach(function (gr) {
      var out = '';
      gr.items.forEach(function (it) {
        if (it.ctx) return;
        if (it.obj) { if (objs) tail += actionHtml(it); return; }
        (it.sub && !it.cmd ? it.sub : [it]).forEach(function (x) { if (extra.indexOf('data-cmd="' + x.cmd + '"') < 0) out += actionHtml(x); });
      });
      if (out) parts.push(out);
    });
    openPop(el, '<div class="sx-menu">' + (extra ? extra + '<hr>' : '') + parts.join('<hr>') + (tail ? '<hr>' + tail : '') + '</div>', { cls: 'sx-pop-menu' });
  }
  /* The desktop toolbar's More: what did not fit, then the selection's rarer properties (spec §8). When the mini bar is not
     on screen (typing, a short screen), the object actions follow, so they are never out of reach. */
  function tbMoreMenu(el) {
    var ids = sel();
    var body = overflowHtml() + extrasHtml();
    if (ids.length && !miniShown()) body += (body ? '<hr>' : '') + objectActionsHtml(ids.length === 1 ? L(ids[0]) : null);
    if (!body) body = '<p class="sx-note">Everything fits in the toolbar.</p>';
    openPop(el, '<div class="sx-menu">' + body + '</div>', { cls: 'sx-pop-menu' });
  }
  /* Position (spec §5.6: "Arrange" becomes this popover): order, align to the page, and the full Position panel. */
  function positionPop(el) {
    var ids = sel();
    if (!ids.length) return;
    var many = ids.length > 1;
    openPop(el, '<div class="sx-menu">' + orderHtml() + '</div>' +
      '<div class="sx-align-grid">' + [['left', 'alL', 'Left'], ['center', 'alC', 'Centre'], ['right', 'alR', 'Right'], ['top', 'alT', 'Top'], ['middle', 'alM', 'Middle'], ['bottom', 'alB', 'Bottom']].map(function (a) {
        return '<button type="button" data-cmd="align2:' + a[0] + '">' + ic(a[1]) + '<span>' + a[2] + '</span></button>';
      }).join('') + '</div><p class="sx-note">' + (many ? 'Aligns to the selection.' : 'Aligns to the page.') + '</p>' +
      '<div class="sx-menu"><button type="button" data-cmd="positionPanel">' + ic('position') + 'Size, rotation and spacing…</button></div>', { title: 'Position', cls: 'sx-pop-pos' });
  }
  /* The title menu (spec §5.3): rename, resize, duplicate, your designs, a copy of the file. */
  function titleMenu(el) {
    var on = S.project ? '' : ' disabled';
    openPop(el, '<div class="sx-menu">' +
      '<button type="button" data-cmd="renameDesign"' + on + '>' + ic('text') + 'Rename</button>' +
      '<button type="button" data-cmd="resize"' + on + '>' + ic('resize') + 'Resize…</button>' +
      '<button type="button" data-cmd="resizeCopy"' + on + '>' + ic('copy') + 'Copy to more sizes…</button>' +
      '<button type="button" data-cmd="duplicateDesign"' + on + '>' + ic('copy') + 'Duplicate design</button>' +
      '<button type="button" data-cmd="projects">' + ic('projects') + 'Your designs</button><hr>' +
      '<button type="button" data-cmd="exportProject"' + on + '>' + ic('file') + 'Download a copy of the file</button></div>', { cls: 'sx-pop-menu' });
  }
  function duplicateDesign() {
    if (!S.project || !LE.project.duplicate) return;
    var id = S.project.id;
    saveNow().then(function () { return LE.project.duplicate(id); }).then(function (copy) {
      var cid = copy && (copy.id || copy);
      if (cid) return openProject(cid, { toast: 'Duplicated. You are editing the copy.' });
    }).catch(function (err) { toast((err && err.message) || 'Could not duplicate this design.'); });
  }
  /* Share opens the Download panel with its Share button in focus (Share needs a fresh tap to open the system sheet). */
  function shareDesign() {
    if (!S.project) { toast('Open a photo or start a design first.'); return; }
    openPanel('export', { tab: 'image' });
    var tries = 0;
    (function find() {
      var b = S.panel === 'export' && E.panelBody.querySelector('[data-act="share"]');
      if (b) { try { b.focus({ preventScroll: false }); } catch (e) {} b.classList.add('sx-attn'); setTimeout(function () { b.classList.remove('sx-attn'); }, 1400); return; }
      if (++tries < 40 && S.panel === 'export') setTimeout(find, 100);
    })();
  }
  /* Commands the camera RAW hook registers (assets/js/raw/le-raw-studio.js); absent when that file is not loaded. */
  /* Which side of the hand-over this page is (le-handover.js has the rules); null where it is off. */
  function handoverRole() {
    var o = location.origin;
    if (o === 'https://justedit.io' || o === 'https://www.justedit.io') return 'main';
    if (o === 'https://agents.justedit.io') return 'agents';
    var t = window.LE_HANDOVER_PEERS;
    if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && t && typeof t.peer === 'string') return t.role === 'agents' ? 'agents' : 'main';
    return null;
  }
  function rawCmd(name) { return !!(PANELS && PANELS._cmds && PANELS._cmds[name]); }
  /* The app menu behind "…" (spec §5.3; round 6 v2): tabs File, Save, Edit, View, Help, each a grid of cards (icon tile,
     title, one line of plain words, the shortcut as a keycap). A search field filters across every tab (Enter runs the
     first match); the "Show info tips" switch sits on top. It is a dialog: Left/Right move between tabs, 1-5 jump to a
     tab, arrows move through the cards as a grid, Tab stays inside, Esc closes and returns focus to "…". Every card keeps
     the old data-cmd name, so links, tests and other modules keep working. The last tab used is remembered
     (localStorage le-menu-tab). On a phone it is a bottom sheet with two columns of cards. */
  var MM_TABS = [['file', 'File'], ['save', 'Save'], ['edit', 'Edit'], ['view', 'View'], ['help', 'Help']];
  var MM_KEY = 'le-menu-tab';
  function mmTab() { var t = ''; try { t = localStorage.getItem(MM_KEY) || ''; } catch (e) {} return MM_TABS.some(function (x) { return x[0] === t; }) ? t : 'file'; }
  function mmItems() {
    var none = !S.project, why = 'Open a design first';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var cmds = PANELS._cmds || {};
    var L = [];
    function add(tab, o) { o.tab = tab; L.push(o); }
    add('file', { cmd: 'newDesign', icon: 'plus', t: 'New design', d: 'Start fresh with a blank page' });
    add('file', { cmd: 'openPhoto', icon: 'image', t: 'Open photo…', d: 'Edit a photo from this device', k: 'Ctrl O' });
    add('file', { cmd: 'projects', icon: 'projects', t: 'Your designs', d: 'Everything saved on this device' });
    if (cmds.startChooser) add('file', { cmd: 'startChooser', icon: 'sparkle', t: 'What are you making?', d: 'Pick a job, get the right sizes' });
    /* more: under a "More" heading, after what everyone needs */
    add('file', { cmd: 'importProject', icon: 'file', t: 'Import a design file…', d: 'A design you saved as a file before', more: 1 });
    if (rawCmd('rawOpen')) add('file', { cmd: 'rawOpen', icon: 'image', t: 'Open RAW photo…', d: 'An unprocessed photo from a camera', more: 1 });
    if (rawCmd('hdrMerge')) add('file', { cmd: 'hdrMerge', icon: 'layers', t: 'Merge to HDR…', d: 'Blend a dark and a bright shot into one', more: 1 });
    var ho = handoverRole();
    if (ho && cmds.handoverSend) add('file', ho === 'agents' ? { cmd: 'handoverSend', icon: 'share', t: 'Open in my studio', d: 'A copy on justedit.io, after a check', more: 1, off: none && why } : { cmd: 'handoverSend', icon: 'share', t: 'Send to agent studio', d: 'A copy on agents.justedit.io, after a check', more: 1, off: none && why });
    add('save', { cmd: 'checkpoint', icon: 'save', t: 'Save a version', d: 'A named copy you can go back to', k: 'Ctrl S', off: none && why });
    add('save', { cmd: 'history', icon: 'history', t: 'Version history', d: 'See and restore earlier versions' });
    add('save', { cmd: 'exportProject', icon: 'file', t: 'Download a copy of the file', d: 'A backup you can open on any device', off: none && why });
    if (LE.design) {
      add('save', { cmd: 'saveDesignFile', icon: 'save', t: 'Save as an open design file', d: 'Readable JSON for code and tools', off: none && why });
      add('save', { cmd: 'shareTemplate', icon: 'share', t: 'Share as a template link', d: 'A link others can open and remix', off: none && why });
    }
    add('edit', { cmd: 'undo', icon: 'undo', t: 'Undo', d: S.canUndo ? 'Step back one change' : 'Nothing to undo yet', k: 'Ctrl Z', off: !S.canUndo && 'Nothing to undo yet' });
    add('edit', { cmd: 'redo', icon: 'redo', t: 'Redo', d: S.canRedo ? 'Bring back what you undid' : 'Nothing to redo', k: 'Ctrl Shift Z', off: !S.canRedo && 'Nothing to redo' });
    add('edit', { cmd: 'replaceAll', icon: 'swap', t: 'Swap colours & fonts…', d: 'Change one everywhere at once', off: none && why });
    add('edit', { cmd: 'resize', icon: 'resize', t: 'Resize…', d: 'New size, same layout', off: none && why });
    if (cmds.resizeCopy) add('edit', { cmd: 'resizeCopy', icon: 'copy', t: 'Copy to more sizes…', d: 'An editable page for each size', off: none && why });
    /* Vector shapes (docs/VECTOR.md): the pen tool and Trace to vector. Combine shapes needs a selection, so it lives on the toolbar and the right-click menu. */
    if (cmds.penStart) add('edit', { cmd: 'penStart', icon: 'pen', t: 'Draw a shape with the pen', d: 'Click to place points, drag for curves', off: none && why });
    if (cmds.art) add('edit', { cmd: 'art', icon: 'sparkle', t: 'Turn a photo into art…', d: 'A sketch, a painting or a cartoon', off: none && why });
    if (cmds.trace) add('edit', { cmd: 'trace', icon: 'wand', t: 'Trace a photo to shapes…', d: 'Turn a logo or sketch into shapes you can recolour', off: none && why });
    add('edit', { cmd: 'pagesPanel', icon: 'pages', t: 'Pages…', d: 'Add, reorder and remove pages', off: none && why });
    add('edit', { cmd: 'brandKit', icon: 'brand', t: 'Brand kit', d: 'Your colours, fonts and logos' });
    if (!isPhone()) add('view', xpOn() ? { cmd: 'mode:simple', icon: 'adjust', t: 'Simple mode', d: 'Back to the simple tools' } : { cmd: 'mode:expert', icon: 'adjust', t: 'Expert mode', d: 'Curves, masks and pro tools' });
    else add('view', { cmd: 'mode:expert', icon: 'adjust', t: 'Expert mode', d: 'Expert needs a larger screen', off: 'Expert needs a larger screen', cls: 'sx-menu-why' });
    add('view', { theme: 1, icon: dark ? 'sun' : 'moon', t: dark ? 'Light mode' : 'Dark mode', d: dark ? 'Bright and clear' : 'Easier on the eyes at night' });
    add('view', { cmd: 'present', icon: 'present', t: 'Present', d: 'Show your pages full screen', k: 'Ctrl Alt P', off: none && why });
    add('view', { cmd: 'fit', icon: 'fit', t: 'Fit to screen', d: 'Show the whole page', k: 'Ctrl 0', off: none && why });
    if (cmds.guidesMenu) add('view', { cmd: 'guidesMenu', icon: 'ruler', t: 'Rulers & grid…', d: 'Line things up exactly', k: 'Shift R', off: none && why });
    add('view', { cmd: 'settings', icon: 'gauge', t: 'Settings', d: 'Speed, storage and offline' });
    add('help', { cmd: 'shortcuts', icon: 'keyboard', t: 'Keyboard shortcuts', d: 'Every key on one sheet', k: '?' });
    add('help', { cmd: 'trustPanel', icon: 'shield', t: 'Privacy proof', d: 'See that nothing leaves this device' });
    if (window.LEWelcome) add('help', { cmd: 'welcome', icon: 'sparkle', t: 'Show the welcome again', d: 'Privacy, photo sources and offline use' });
    if (window.LEAgent) add('help', { cmd: 'agentMode', icon: 'sparkle', t: 'Agent mode…', d: 'Let an AI agent drive the editor', more: 1 });
    if (rawCmd('rawLicence')) add('help', { cmd: 'rawLicence', icon: 'file', t: 'Camera RAW licence', d: 'The licence of the RAW engine', more: 1 });
    add('help', { href: '../recipes/', icon: 'recipes', t: 'Recipe library', d: 'Ready-made looks and edits' });
    add('help', { href: '../pdf-studio/', icon: 'file', t: 'Go to PDF Studio', d: 'Sign, fill, merge and convert PDFs' });
    add('help', { href: '../', icon: 'home', t: 'JustEdit home', d: 'Every tool and studio', home: 1 });
    return L.filter(function (o) { return !o.more; }).concat(L.filter(function (o) { return o.more; }));
  }
  function mmCard(o) {
    var tag = o.href ? 'a' : 'button';
    var attrs = o.href ? ' href="' + o.href + '"' + (o.home ? ' data-home' : '') : ' type="button"' + (o.theme ? ' data-theme-toggle' : ' data-cmd="' + o.cmd + '"') + (o.off ? ' disabled' : '');
    var tabName = MM_TABS.filter(function (x) { return x[0] === o.tab; })[0][1];
    return '<' + tag + attrs + ' class="sx-mm-card' + (o.cls ? ' ' + o.cls : '') + '" data-tab="' + o.tab + '" data-q="' + esc((o.t + ' ' + o.d + ' ' + tabName).toLowerCase()) + '">' +
      '<span class="sx-mm-tile" aria-hidden="true">' + ic(o.icon) + '</span>' +
      (o.k && !coarse() ? '<kbd class="sx-mm-key">' + esc(o.k) + '</kbd>' : '') +
      '<span class="sx-mm-t">' + esc(o.t) + '</span><small class="sx-mm-d">' + esc(o.d) + '</small>' +
      '<span class="sx-mm-in" aria-hidden="true">' + esc(tabName) + '</span></' + tag + '>';
  }
  function appMenu(el) {
    var items = mmItems();
    var tab = mmTab();
    var tips = tipsOn();
    var html = '<div class="sx-mm" data-tab="' + tab + '">' +
      '<div class="sx-mm-top">' +
        '<label class="sx-mm-search">' + ic('search') + '<input type="search" placeholder="Search commands…" aria-label="Search commands" autocomplete="off" spellcheck="false"></label>' +
        '<button type="button" class="sx-am-tips" role="switch" data-tips-toggle aria-checked="' + tips + '"><span>Show info tips</span><i class="sx-am-sw" aria-hidden="true"></i></button>' +
      '</div>' +
      '<div class="sx-mm-tabs" role="tablist" aria-label="Menu sections"><span class="sx-mm-ind" aria-hidden="true"></span>' +
        MM_TABS.map(function (t, i) { return '<button type="button" role="tab" id="sx-mm-tab-' + t[0] + '" data-mm-tab="' + t[0] + '" aria-controls="sx-mm-panel" aria-selected="' + (t[0] === tab) + '" tabindex="' + (t[0] === tab ? 0 : -1) + '" title="' + t[1] + ' (' + (i + 1) + ')">' + t[1] + '</button>'; }).join('') +
      '</div>' +
      '<div class="sx-mm-panel" id="sx-mm-panel" role="tabpanel" aria-labelledby="sx-mm-tab-' + tab + '">' +
        '<div class="sx-mm-grid">' + items.filter(function (o) { return !o.more; }).map(mmCard).join('') + '<h3 class="sx-mm-sub">More</h3>' + items.filter(function (o) { return o.more; }).map(mmCard).join('') + '</div>' +
        '<p class="sx-mm-none" hidden>No commands match.</p>' +
      '</div></div>';
    openPop(el, html, { cls: 'sx-pop-app', label: 'Menu', focus: false });
    var root2 = E.pop.querySelector('.sx-mm');
    mmShow(root2, tab, 0);
    requestAnimationFrame(function () { root2.classList.add('is-ready'); });
    var first = mmFirst(root2);
    if (first) try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
  }
  function mmCards(m) { return [].slice.call(m.querySelectorAll('.sx-mm-card')).filter(function (c) { return !c.hidden; }); }
  function mmFirst(m) { return mmCards(m).filter(function (c) { return !c.disabled; })[0]; }
  /* Show one tab: its cards, the sliding indicator, the panel's label; dir slides the panel in from that side. */
  function mmShow(m, tab, dir) {
    m.setAttribute('data-tab', tab);
    m.classList.remove('is-search');
    var q = m.querySelector('.sx-mm-search input');
    if (q) q.value = '';
    m.querySelector('.sx-mm-none').hidden = true;
    [].forEach.call(m.querySelectorAll('[role="tab"]'), function (b) { var on = b.getAttribute('data-mm-tab') === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    m.querySelector('[role="tabpanel"]').setAttribute('aria-labelledby', 'sx-mm-tab-' + tab);
    var n = 0;
    [].forEach.call(m.querySelectorAll('.sx-mm-card'), function (c) { var on = c.getAttribute('data-tab') === tab; c.hidden = !on; if (on) c.style.setProperty('--n', n++); });
    m.querySelector('.sx-mm-sub').hidden = !m.querySelector('.sx-mm-sub ~ .sx-mm-card[data-tab="' + tab + '"]');
    mmIndicator(m);
    mmEnter(m, dir);
    try { localStorage.setItem(MM_KEY, tab); } catch (e) {}
  }
  function mmIndicator(m) {
    var b = m.querySelector('[role="tab"][aria-selected="true"]'), ind = m.querySelector('.sx-mm-ind');
    if (!b || !ind) return;
    ind.style.width = b.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + b.offsetLeft + 'px)';
    if (b.scrollIntoView && b.parentNode.scrollWidth > b.parentNode.clientWidth) try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
  }
  /* The panel slides and fades in; the cards follow a few ms apart (CSS; nothing under reduced motion). */
  function mmEnter(m, dir) {
    var g = m.querySelector('.sx-mm-grid');
    g.classList.remove('is-in');
    g.style.setProperty('--dx', (dir || 0) * 14 + 'px');
    void g.offsetWidth;
    g.classList.add('is-in');
  }
  function mmFilter(m, text) {
    var q = text.trim().toLowerCase();
    if (!q) { mmShow(m, m.getAttribute('data-tab'), 0); return; }
    m.classList.add('is-search');
    m.querySelector('.sx-mm-sub').hidden = true;
    var words = q.split(/\s+/), n = 0;
    [].forEach.call(m.querySelectorAll('.sx-mm-card'), function (c) {
      var hay = c.getAttribute('data-q');
      var on = words.every(function (w) { return hay.indexOf(w) >= 0; });
      c.hidden = !on;
      if (on) c.style.setProperty('--n', n++);
    });
    var none = m.querySelector('.sx-mm-none');
    none.hidden = n > 0;
    if (!n) none.textContent = 'No commands match “' + text.trim() + '”.';
    mmEnter(m, 0);
  }
  /* Cards in reading order: the grid's columns are read from where the cards sit. */
  function mmCols(cards) { if (!cards.length) return 1; var top = cards[0].offsetTop, n = 0; for (var i = 0; i < cards.length && cards[i].offsetTop === top; i++) n++; return Math.max(1, n); }
  E.pop.addEventListener('keydown', function (e) {
    var m = E.pop.querySelector('.sx-mm');
    if (!m) return;
    var k = e.key, t = e.target;
    var inSearch = t.matches && t.matches('.sx-mm-search input');
    var tabs = [].slice.call(m.querySelectorAll('[role="tab"]'));
    var cur = tabs.findIndex(function (b) { return b.getAttribute('data-mm-tab') === m.getAttribute('data-tab'); });
    var go = function (i, focusTab) { i = (i + tabs.length) % tabs.length; mmShow(m, tabs[i].getAttribute('data-mm-tab'), i > cur ? 1 : -1); if (focusTab) tabs[i].focus(); };
    var stop = function () { e.preventDefault(); e.stopPropagation(); };
    if (inSearch) {
      if (k === 'Enter') { var hit = mmCards(m).filter(function (c) { return !c.disabled; })[0]; stop(); if (hit) hit.click(); return; }
      if (k === 'Escape' && t.value) { stop(); t.value = ''; mmFilter(m, ''); return; }
      if (k === 'ArrowDown') { var c0 = mmFirst(m); if (c0) { stop(); c0.focus(); } }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-5]$/.test(k)) { stop(); go(+k - 1, false); var f = mmFirst(m); if (f && !t.matches('[role="tab"]')) f.focus(); else tabs[+k - 1].focus(); return; }
    if (t.matches && t.matches('[role="tab"]')) {
      if (k === 'ArrowRight' || k === 'ArrowLeft') { stop(); go(cur + (k === 'ArrowRight' ? 1 : -1), true); return; }
      if (k === 'Home' || k === 'End') { stop(); go(k === 'Home' ? 0 : tabs.length - 1, true); return; }
      if (k === 'ArrowDown') { var c1 = mmFirst(m); if (c1) { stop(); c1.focus(); } return; }
    }
    var cards = mmCards(m);
    var i = cards.indexOf(t);
    if (i >= 0 && /^Arrow|^Home$|^End$/.test(k)) {
      var cols = mmCols(cards), j = i;
      if (k === 'ArrowRight') j = Math.min(cards.length - 1, i + 1);
      else if (k === 'ArrowLeft') j = Math.max(0, i - 1);
      else if (k === 'ArrowDown') j = i + cols < cards.length ? i + cols : (Math.floor(i / cols) < Math.floor((cards.length - 1) / cols) ? cards.length - 1 : i);
      else if (k === 'ArrowUp') { if (i - cols < 0) { stop(); (m.classList.contains('is-search') ? m.querySelector('.sx-mm-search input') : tabs[cur]).focus(); return; } j = i - cols; }
      else if (k === 'Home') j = 0;
      else if (k === 'End') j = cards.length - 1;
      stop();
      /* a disabled card cannot take focus: go on in the same direction to the next one that can */
      var step = /Right|Down|Home/.test(k) ? 1 : -1;
      while (cards[j] && cards[j].disabled) j += step;
      if (cards[j]) cards[j].focus();
      return;
    }
    /* typing a letter starts a search */
    if (k.length === 1 && /[a-z]/i.test(k) && !(t.matches && t.matches('input'))) {
      var inp = m.querySelector('.sx-mm-search input');
      e.stopPropagation();
      inp.focus();
    }
  });
  E.pop.addEventListener('input', function (e) {
    var m = e.target.closest && e.target.closest('.sx-mm');
    if (m && e.target.matches('.sx-mm-search input')) mmFilter(m, e.target.value);
  });
  E.pop.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mm-tab]');
    var m = b && b.closest('.sx-mm');
    if (!m) return;
    var tabs = [].slice.call(m.querySelectorAll('[role="tab"]'));
    var cur = tabs.findIndex(function (x) { return x.getAttribute('data-mm-tab') === m.getAttribute('data-tab'); });
    if (b.getAttribute('data-mm-tab') !== m.getAttribute('data-tab') || m.classList.contains('is-search')) mmShow(m, b.getAttribute('data-mm-tab'), tabs.indexOf(b) > cur ? 1 : -1);
  });
  /* The highlight that follows the pointer over a card (one CSS variable pair, set once a frame). */
  (function () {
    var raf = 0, ev = null;
    E.pop.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      ev = e;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var c = ev.target.closest && ev.target.closest('.sx-mm-card');
        if (!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', Math.round(ev.clientX - r.left) + 'px');
        c.style.setProperty('--my', Math.round(ev.clientY - r.top) + 'px');
      });
    });
  })();
  function toggleTips(b) {
    var on = !tipsOn();
    setTips(on);
    if (b) b.setAttribute('aria-checked', String(on));
    toast(on ? 'Info tips are on' : 'Info tips are off. Turn them back on in the menu or Settings.');
  }
  /* The logo and "JustEdit home": save unsaved work first, then leave (no "leave site?" prompt). */
  function goHome(e, a) {
    if (!S.dirty || !S.project) return;
    e.preventDefault();
    var href = a.href;
    saveNow().then(function () { location.href = href; });
  }
  function fileMenu(el) { appMenu(el); }
  /* Phone: a long press on Undo offers Redo (spec §10; Redo is also in the menu). */
  (function undoHold() {
    var t = 0;
    E.head.addEventListener('pointerdown', function (e) {
      var u = e.target.closest && e.target.closest('[data-cmd="undo"]');
      if (!u || !isPhone()) return;
      clearTimeout(t);
      t = setTimeout(function () { t = -1; openPop(u, '<div class="sx-menu"><button type="button" data-cmd="redo"' + (S.canRedo ? '' : ' disabled') + '>' + ic('redo') + 'Redo</button></div>', { cls: 'sx-pop-menu' }); }, 520);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { E.head.addEventListener(k, function () { if (t > 0) clearTimeout(t); }); });
    E.head.addEventListener('click', function (e) { if (t === -1 && e.target.closest('[data-cmd="undo"]')) { e.stopPropagation(); t = 0; } }, true);
  })();
  function zoomMenu(el) {
    openPop(el, '<div class="sx-menu">' + [['fit', 'Fit to screen'], ['0.5', '50%'], ['1', '100%'], ['2', '200%'], ['4', '400%']].map(function (z) { return '<button type="button" data-cmd="zoomTo:' + z[0] + '">' + z[1] + '</button>'; }).join('') + '</div>', { cls: 'sx-pop-menu' });
  }
  function pagesMenu(el) {
    if (!S.project) return;
    var p = S.project;
    S.pageThumbs[p.activePage] = artboard(160);
    var html = '<div class="sx-pages">';
    p.pages.forEach(function (pg, i) {
      var t = S.pageThumbs[i];
      html += '<button type="button" class="sx-page' + (i === p.activePage ? ' is-on' : '') + '" data-cmd="page:' + i + '" aria-label="Page ' + (i + 1) + '"><span class="sx-page-art" style="aspect-ratio:' + pg.width + '/' + pg.height + '">' + (t ? '<img alt="" src="' + t.toDataURL('image/jpeg', 0.7) + '">' : '<b>' + (i + 1) + '</b>') + '</span><small>Page ' + (i + 1) + '</small></button>';
    });
    html += '</div><div class="sx-menu sx-menu-row"><button type="button" data-cmd="addPage">' + ic('plus') + 'Add page</button><button type="button" data-cmd="dupPage">' + ic('copy') + 'Duplicate</button><button type="button" data-cmd="delPage" class="is-danger"' + (p.pages.length < 2 ? ' disabled' : '') + '>' + ic('trash') + 'Delete</button><button type="button" data-cmd="pagesPanel">' + ic('pages') + 'All pages…</button></div>';
    openPop(el, html, { title: 'Pages', cls: 'sx-pop-pages' });
  }
  /* The ? sheet. view: 'simple' | 'expert' (default: the current mode). A switch at the top shows either set. */
  function sheetSwitch(view) {
    var w = document.createElement('div');
    w.className = 'sx-keys-switch';
    w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Shortcuts for');
    w.innerHTML = '<button type="button" class="btn btn-sm" data-keys-view="simple" aria-pressed="' + (view === 'simple') + '">Simple mode</button><button type="button" class="btn btn-sm" data-keys-view="expert" aria-pressed="' + (view === 'expert') + '">Expert mode</button><small>Switch modes: Ctrl Shift E</small>';
    [].forEach.call(w.querySelectorAll('[data-keys-view]'), function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-keys-view'); if (v !== view) shortcuts(v); }); });
    return w;
  }
  function shortcuts(view) {
    view = view === 'simple' || view === 'expert' ? view : (xpOn() ? 'expert' : 'simple');
    if (view === 'expert') {
      var open = function () { if (LE.expert && LE.expert.shortcutSheet) { var n = LE.expert.shortcutSheet(); if (n && n.prepend) n.prepend(sheetSwitch('expert')); } };
      if (LE.expert && LE.expert.shortcutSheet) open(); else LE.lazy(XP_JS).then(function () { return LE.expert.load(); }).then(open, function () { toast('Expert shortcuts could not load. Check your connection.'); });
      return;
    }
    var rows = [
      ['Switch Simple / Expert mode', 'Ctrl Shift E'],
      ['Undo / Redo', 'Ctrl Z · Ctrl Shift Z'], ['Duplicate', 'Ctrl D'], ['Delete', 'Del'], ['Group / Ungroup', 'Ctrl G · Ctrl Shift G'],
      ['Copy / Paste layers', 'Ctrl C · Ctrl V'], ['Nudge', 'Arrows (Shift ×10)'], ['Layer order', 'Ctrl ] · Ctrl [ · Ctrl Shift ] · Ctrl Shift ['], ['Duplicate while dragging', 'Alt + drag'], ['Keep to one direction', 'Shift + drag'], ['Move without snapping', 'Hold Ctrl while dragging'], ['Resize from the centre', 'Alt + drag a handle'], ['Edit text / crop photo', 'Double-click'],
      ['Finish text or crop', 'Esc · Enter'], ['Pan', 'Space + drag · scroll'], ['Zoom', 'Ctrl + scroll · pinch'], ['Fit to screen', 'Ctrl 0 · Shift 1'], ['Zoom to 100%', 'Ctrl 1'], ['Zoom to selection', 'Shift 2'],
      ['Add text', 'T'], ['Rectangle', 'R · U'], ['Ellipse', 'C · O · E'], ['Line', 'L'], ['Draw', 'P'], ['Compare with original', 'Hold \\'],
      ['Save a version', 'Ctrl S'], ['Download', 'Ctrl E'], ['Add photos', 'Ctrl O'], ['Copy / paste style', 'Ctrl Alt C · Ctrl Alt V'],
      ['Find text', 'Ctrl F'], ['Find and replace text', 'Ctrl H'], ['Link', 'Ctrl K'], ['Rulers & guides', 'Shift R'], ['Grid', "Shift '"], ['Stretch a photo or words, or keep a shape’s proportions', 'Shift + drag corner'], ['Next / previous page', 'Alt ↓ · Alt ↑'], ['Present full screen', 'Ctrl Alt P'], ['This sheet', '?']
    ];
    openModal('Keyboard <em>shortcuts</em>', '<div class="sx-keys-wrap"><div class="sx-keys">' + rows.map(function (r) { return '<div><span>' + esc(r[0]) + '</span><span class="sx-keys-k">' + String(r[1]).split(' · ').map(function (k) { return '<kbd>' + esc(k) + '</kbd>'; }).join('') + '</span></div>'; }).join('') + '</div></div>', { wide: true });
    var wrap = E.modal.querySelector('.sx-keys-wrap'); if (wrap) wrap.prepend(sheetSwitch('simple'));
  }

  /* ---------- Events ---------- */
  function onSelect() {
    var ids = sel();
    if (ids.length) S.pageBg = false;
    var key = ids.join(',');
    renderToolbar();
    placeMini();
    if (key !== S.selKey) {
      S.selKey = key;
      fire('select', ids);
      var spec = PANELS[S.panel];
      if (spec && spec.select && !S.preview) renderPanel(true);
      autoPanel(ids);
    }
  }

  /* ---------- Selecting on the canvas opens its edit controls ----------
     A shape, text, photo, icon or group picked on the canvas opens Edit in the side panel (the bottom sheet at peek on a
     phone); several at once open Position → Arrange (align, order, opacity). Clearing the selection returns to the panel
     that was open before. Only a selection the person made on the canvas (pointer or keys) does this: adding a heading from
     the Text panel keeps the Text panel. A panel the person pinned, a panel that already follows the selection (Adjust,
     Filters, Effects…), a draw / crop tool, or typing in a field all leave the panel alone; keyboard focus never moves. */
  var AUTO = { downAt: 0, keyAt: 0, prev: null, opts: null, wait: 0 };
  /* Only the latest press counts: one on the canvas arms it, one anywhere else (a panel button) disarms it. */
  document.addEventListener('pointerdown', function (e) { AUTO.downAt = E.stage && E.stage.contains(e.target) ? Date.now() : 0; AUTO.keyAt = 0; }, true);
  document.addEventListener('keydown', function () {
    var a = document.activeElement;
    AUTO.keyAt = !a || a === document.body || (E.stage && E.stage.contains(a)) ? Date.now() : 0;
  }, true);
  /* A panel that adds a thing and hands over to Edit (3D objects) says where it came from: Edit then has Back to that panel
     in its header, and clearing the selection on the canvas returns there, the same as an Edit opened by a canvas pick. */
  function editFrom(prev, opts, panel) {   /* panel: the editor to open when it is not Edit (the chart and table editor) */
    var o = Object.assign({}, opts || {}), to = panel && PANELS[panel] ? panel : 'edit';
    if (prev && PANELS[prev.id] && prev.id !== to) { o.back = prev.id; o.backOpts = prev.opts || {}; } else prev = null;
    openPanel(to, o);
    if (prev && PANELS[prev.id] && S.panel === to) { AUTO.prev = { id: prev.id, opts: prev.opts || {} }; AUTO.opts = S.panelOpts; }
  }
  function typingNow() { var a = document.activeElement; return !!(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)); }
  function autoOpen() { return !!(AUTO.opts && S.panel && S.panelOpts === AUTO.opts); }
  function autoPanel(ids) {
    if (S.preview || !E.start.hidden || window.LE_AGENT_HEADLESS === true) return;
    if (xpOn()) return;   /* Expert has its own inspector: a simple panel opened by a canvas click would cover its stage */
    if (Date.now() - Math.max(AUTO.downAt, AUTO.keyAt) > 1500) return;   /* not the person's own pick on the canvas */
    if (S.pinned && S.pinned === S.panel) return;
    if (S.tool === 'draw' || S.tool === 'crop' || S.panel === 'draw' || S.panel === 'export') return;
    /* An inspection panel (Photo details, Palette, Before / after) reads the selection: it stays. */
    if (S.panel === 'apps' && S.panelOpts && /^(metadata|palette|compare)$/.test(S.panelOpts.app || '')) return;
    if (S.panel && E.panel.contains(document.activeElement) && typingNow()) return;
    var wasAuto = autoOpen();
    if (!ids.length) {
      if (!wasAuto) return;
      var back = AUTO.prev;
      AUTO.prev = null; AUTO.opts = null;
      if (back && PANELS[back.id]) openPanel(back.id, back.opts); else closePanel();
      return;
    }
    var want = ids.length > 1 ? ['layers', { tab: 'arrange' }] : ['edit', {}];
    if (!PANELS[want[0]]) return;
    if (S.panel === want[0] && (want[0] !== 'layers' || S.panelOpts.tab === 'arrange')) return;
    var cur = PANELS[S.panel];
    /* A panel that already follows the selection stays, unless it cannot show this one (Edit with several things). */
    if (cur && cur.select && !wasAuto && !(S.panel === 'edit' && ids.length > 1)) return;
    /* An app that reads the selected photo (Photo details, Before and after) is an inspection panel: it follows too. */
    if (S.panel === 'apps' && !wasAuto && PANELS._appFollows && PANELS._appFollows[S.panelOpts && S.panelOpts.app] === 1) return;
    /* The panel opens a moment later (below). A panel the person asked for meanwhile is the newer request: it stays. */
    var gen0 = PM.gen;
    var go = function () {
      if (PM.gen !== gen0) return;
      if (sel().join(',') !== ids.join(',') || xpOn()) return;
      if (S.tool === 'draw' || S.tool === 'crop' || S.preview) return;   /* a double-click went on into crop */
      if (!E.pop.hidden) return;   /* a popover opened from the right-click menu meanwhile (Link…, Transparency…) stays */
      if (!autoOpen()) AUTO.prev = S.panel ? { id: S.panel, opts: S.panelOpts } : null;
      /* Docked like any panel: the canvas makes room, so the panel never covers the design (the owner's call). */
      AUTO.floatNext = false;
      var o = Object.assign({ sheet: 'peek' }, want[1]);
      var fresh = !S.panel;   /* with a panel already open, picking another layer only fades its contents (renderPanel) */
      openPanel(want[0], o);
      AUTO.opts = S.panelOpts;
      if (fresh) {
        E.panel.classList.remove('is-auto'); void E.panel.offsetWidth; E.panel.classList.add('is-auto');
        clearTimeout(AUTO.calm); AUTO.calm = setTimeout(function () { E.panel.classList.remove('is-auto'); }, 600);
      }
    };
    /* Mid-drag the layout must not change under the pointer: open once the pointer is up. */
    var tries = 0;
    clearTimeout(AUTO.wait);
    var when = function () { if (S.pointer && ++tries < 120) { AUTO.wait = setTimeout(when, 50); return; } go(); };
    /* Wait out a double-click (crop) first: the docked panel makes room, and the canvas must not move between the clicks. */
    AUTO.wait = setTimeout(when, 320);
  }
  /* A tap or click on the photo that is already selected (no drag) opens Edit photo when the open panel is one that adds
     things (or none): after adding a photo from Photos or the gallery, the photo is selected but the Photos panel stays, and
     picking it again used to change nothing. The usual rules hold (pinned panel, draw / crop, typing, a double-click into crop). */
  document.addEventListener('pointerdown', function (e) {
    var ok = E.stage && E.stage.contains(e.target) && e.button === 0 && !(e.target.closest && e.target.closest('button, a, input, select, textarea, [contenteditable="true"]'));
    AUTO.again = ok ? { x: e.clientX, y: e.clientY, key: S.selKey, at: Date.now() } : null;
  }, true);
  document.addEventListener('pointerup', function (e) {
    var a = AUTO.again;
    AUTO.again = null;
    /* (under 450 ms: a long press opens the context menu instead) */
    if (!a || !S.project || S.tool !== 'select' || Date.now() - a.at > 450 || Math.abs(e.clientX - a.x) > 5 || Math.abs(e.clientY - a.y) > 5) return;
    var l = one();
    if (!l || l.type !== 'image' || l.model3d || S.selKey !== a.key || a.key !== l.id) return;
    var r = scene.screenRect(l.id);
    if (!r || e.clientX < r.left || e.clientX > r.left + r.width || e.clientY < r.top || e.clientY > r.top + r.height) return;
    /* Only from a panel that adds things (or none): a tool working on this photo (Upscale, Hide parts, the cut-out) stays. */
    if (S.panel && !/^(uploads|elements|templates|text|projects|pages)$/.test(S.panel)) return;
    if (S.pinned && S.pinned === S.panel) return;
    if (document.querySelector('.pk-pop.is-on, .pk-sheet.is-on, .sx-modal:not([hidden])')) return;
    AUTO.downAt = Date.now();
    autoPanel([l.id]);
  }, true);
  /* Edit photo for one photo (the selected one, or id): selects it and opens the panel, on a page when asked
     ({ page: 'adjust' | 'filters' | 'looks' | 'effects' | 'plain' }). The add flows (the gallery's "Add and edit", the toast's
     "Edit photo"), the toolbar, the right-click menu and the photo's More all come here. */
  function editPhoto(id, opts) {
    var l = id ? L(id) : one();
    if (!l || l.type !== 'image') { openPanel('photo', opts || {}); return; }
    if (sel().join(',') !== l.id) scene.select([l.id]);
    AUTO.opts = null; AUTO.prev = null;
    openPanel('photo', Object.assign({}, opts || {}));
  }
  /* The photo "Edit photo" means when nothing is selected: the design's own photo, or the only one on the page. */
  function pagePhoto() {
    if (!S.project) return null;
    var b = baseLayer();
    if (b) return b.id;
    var ims = scene.layers().filter(function (l) { return l.type === 'image' && l.src && !l.model3d && !l.hidden; });
    return ims.length === 1 ? ims[0].id : null;
  }
  function pinPanel() {
    S.pinned = S.pinned === S.panel ? null : S.panel;
    var b = E.panelHead.querySelector('[data-cmd="pinPanel"]');
    if (b) { b.setAttribute('aria-pressed', String(!!S.pinned && S.pinned === S.panel)); var bt = b.querySelector('span'); if (bt) bt.textContent = S.pinned ? 'Pinned' : 'Pin'; }
    if (S.pinned) { AUTO.opts = null; AUTO.prev = null; }
    toast(S.pinned ? 'Pinned. This panel stays open.' : 'Unpinned.', { ms: 2200 });
  }
  function layerCount() { return scene._doc && scene._doc.layers ? scene._doc.layers.length : 0; }
  /* ---------- Quiet chrome during a gesture (speed plan S1) ----------
     While a finger or the mouse is working on the canvas (a move, resize, rotate, pinch, wheel zoom or pan), the toolbar,
     the swatches, the panel and the mini bar are not redrawn for every step: the scene keeps drawing, modules still hear
     every change, and the chrome catches up in one pass when the gesture ends (settle). S.pointer is a press on the canvas;
     QUIET.n counts the gestures the scene itself reports (scene.on('gesture'), where the scene has it). */
  var QUIET = { n: 0, due: false, at: 0, raf: 0 };
  /* A gesture report with no end (a lost event) stops counting after 4 s, so the chrome can never stay asleep. */
  function busy() { return !!(S.pointer || (QUIET.n > 0 && Date.now() - QUIET.at < 4000)); }
  function paintDims() {
    var dims = byId('sx-dims');
    if (!dims) return;
    var d = doc(), t = d.width + ' × ' + d.height + ' px';
    if (dims._t !== t || dims.textContent !== t) { dims._t = t; dims.textContent = t; }
  }
  function settle() {
    if (busy()) return;
    QUIET.n = 0;
    placeMini();
    renderToolbar();
    if (QUIET.due) { QUIET.due = false; syncSwatches(); paintDims(); }
    refreshPanelSoon();
    if (S.saveDue && S.dirty) { S.saveDue = false; clearTimeout(S.saveTimer); S.saveTimer = setTimeout(autoSave, 700); }
  }
  function onGesture(e) {
    if (!e) return;
    /* .le-gesture on the studio root while the scene reports a gesture: the skins stop blurring the bars over the canvas
       (le-skins.css; the rule is scoped to the bars). Off again at rest, and by the 4 s guard below at the latest. */
    if (e.phase === 'start') { QUIET.n++; QUIET.at = Date.now(); root.classList.add('le-gesture'); clearTimeout(QUIET.gT); QUIET.gT = setTimeout(function () { if (!busy()) root.classList.remove('le-gesture'); }, 4200); }
    else if (e.phase === 'end') { QUIET.n = Math.max(0, QUIET.n - 1); if (!QUIET.n) { clearTimeout(QUIET.gT); root.classList.remove('le-gesture'); } if (!busy()) setTimeout(settle, 0); }
  }
  function onChange() {
    if (S.silent || S.preview) return;
    /* Something was added: lower the phone sheet so the new thing is in view (and selected) above it. */
    var n = layerCount();
    /* (a photo added from a menu of photos: half the screen, so the menu shows it too) */
    if (n > S.layerCount && !S.pointer) { var last = scene.layers()[n - 1]; if (last && last.type === 'image' && photoMenu()) { if (isPhone() && S.sheet === 'full') openSheet('half'); } else peekSheet(); }
    S.layerCount = n;
    styleNewPaths();
    markDirty();
    if (busy()) { QUIET.due = true; if (QUIET.n > 0) QUIET.at = Date.now(); fire('change'); return; }
    renderToolbarSoon();
    syncSwatches();
    placeMini();
    refreshPanelSoon();
    paintDims();
    fire('change');
  }
  function onHistory(e) {
    /* S.pageHist: page operations (le-studio-pages.js) share the one Undo with the scene */
    S.canUndo = !!e.canUndo || !!(S.pageHist && S.pageHist.canUndo());
    S.canRedo = !!e.canRedo || !!(S.pageHist && S.pageHist.canRedo());
    fire('history', e);
    var u = E.head.querySelector('[data-cmd="undo"]'), r = E.head.querySelector('[data-cmd="redo"]');
    if (u) u.disabled = !S.canUndo;
    if (r) r.disabled = !S.canRedo;
  }
  function onZoom(e) {
    S.view = { zoom: e.zoom, panX: e.panX, panY: e.panY };
    if (!S.fitting) S.autoFit = false;
    /* A pinch or a wheel zoom reports many steps per frame: the zoom readout and the mini bar follow once per frame. */
    if (busy()) {
      if (QUIET.n > 0) QUIET.at = Date.now();
      if (!QUIET.raf) QUIET.raf = requestAnimationFrame(function () { QUIET.raf = 0; paintZoom(); placeMini(); });
    } else { paintZoom(); placeMini(); }
    fire('zoom', e);
  }
  function onTool(e) {
    var prev = S.tool;
    S.tool = e.tool;
    root.setAttribute('data-tool', e.tool);
    if (e.tool === 'crop') {
      var l = one();
      S.cropStart = l ? { id: l.id, crop: JSON.stringify(l.crop) } : null;
    } else if (prev === 'crop' && S.cropStart) {
      var after = L(S.cropStart.id);
      if (after && S.cropStart.id === S.baseId && JSON.stringify(after.crop) !== S.cropStart.crop) {
        studio().baseRegion = clone(after.crop);
        studio().anchor = null;
      }
      S.cropStart = null;
    }
    renderToolbar();
    placeMini();
  }
  /* Undo and redo are marked, so a panel that follows the selection redraws its controls to the restored values. */
  ['undo', 'redo'].forEach(function (n) { var f = scene[n]; scene[n] = function () { S.jumpAt = Date.now(); return f.apply(scene, arguments); }; });
  scene.on('select', onSelect);
  /* A click on an empty part of the page picks the page (its toolbar shows): Delete then removes its background. A selection,
     or a click off the page, drops it. */
  E.sceneEl.addEventListener('pointerdown', function (e) {
    var x = e.clientX, y = e.clientY;
    S.pageBg = false;
    setTimeout(function () {
      var r = S.project && !sel().length ? scene.pageRect() : null;
      S.pageBg = !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }, 0);
  });
  scene.on('change', onChange);
  scene.on('history', onHistory);
  scene.on('zoom', onZoom);
  scene.on('gesture', onGesture);
  /* Anything a panel could have been built from moves the keep epoch (see KEEP above). */
  ['change', 'select', 'history', 'tool', 'edit-text'].forEach(function (n) { scene.on(n, keepBump); });
  document.addEventListener('input', keepBump, true);
  document.addEventListener('change', keepBump, true);
  [E.panelBody, E.pop, E.modal].forEach(function (n) { if (!n) return; n.addEventListener('click', keepBump, true); n.addEventListener('keydown', keepBump, true); });
  window.addEventListener('storage', keepBump);
  window.addEventListener('le-photos', function (e) { if (!(e.detail && e.detail.look)) keepBump(); });
  /* Photos added or deleted in another tab: looked up again when this one is looked at. */
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') photosChanged({ look: true }); });
  window.addEventListener('focus', function () { photosChanged({ look: true }); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) photosChanged({ look: true }); });
  scene.on('tool', onTool);
  scene.on('edit-text', function (e) { S.editing = !!e.editing; placeMini(); renderToolbar(); textFocus(e); });
  /* Phone: editing words zooms in on them, above the keyboard, like the big mobile editors (the page never shrinks to make room).
     The sheet and tab bar step aside while typing; Done (or tapping away) zooms back out to the whole page. */
  var TF = null;
  function animView(z, x, y, ms, done) {
    var v0 = scene.view(), t0 = 0;
    if (!ms || reduced()) { S.fitting = true; scene.setView(z, x, y); S.fitting = false; if (done) done(); return; }
    var id = (TF && TF.anim) || 0;
    if (id) cancelAnimationFrame(id);
    function ease(t) { return 1 - Math.pow(1 - t, 4); }   /* a strong ease-out: moves at once, settles gently */
    function step(ts) {
      /* a finger is on the canvas: the page stays where it was touched, and goes on when the finger lifts */
      if (S.pointer) { t0 = 0; v0 = scene.view(); if (TF) TF.anim = requestAnimationFrame(step); return; }
      if (!t0) t0 = ts;
      var k = Math.min(1, (ts - t0) / ms), e = ease(k);
      S.fitting = true;
      scene.setView(v0.zoom + (z - v0.zoom) * e, v0.panX + (x - v0.panX) * e, v0.panY + (y - v0.panY) * e);
      S.fitting = false;
      if (k < 1) { var n = requestAnimationFrame(step); if (TF) TF.anim = n; } else if (done) done();
    }
    var n0 = requestAnimationFrame(step);
    if (TF) TF.anim = n0;
  }
  function focusEditedText(ms) {
    if (!TF || !scene._editing) return;
    var sr = scene.screenRect(scene._editing), el = E.sceneEl.getBoundingClientRect();
    if (!sr || !sr.width) return;
    var v = scene.view();
    /* the layer in page units, from where it is drawn now */
    var lx = (sr.left - el.left - v.panX) / v.zoom, ly = (sr.top - el.top - v.panY) / v.zoom, lw = sr.width / v.zoom, lh = sr.height / v.zoom;
    var vv = window.visualViewport;
    var visBottom = Math.min(el.bottom, vv ? vv.offsetTop + vv.height : innerHeight);
    var w = el.width, hh = Math.max(120, visBottom - el.top);
    var z = Math.min((w - 40) / lw, (hh * 0.55) / Math.max(lh, 1));
    z = clamp(z, TF.zoom, Math.max(TF.zoom, 6));   /* only ever zoom in, never smaller than the page was */
    animView(z, w / 2 - (lx + lw / 2) * z, Math.min(hh * 0.42, hh - 24 - lh * z / 2) - (ly + lh / 2) * z, ms);
  }
  function onVV() { clearTimeout(TF && TF.vvT); if (TF) TF.vvT = setTimeout(function () { focusEditedText(220); }, 60); }
  function textFocus(e) {
    if (e.editing) {
      if (!isPhone() || TF) return;
      var v = scene.view();
      TF = { zoom: v.zoom, autoFit: S.autoFit };
      S.autoFit = false;
      root.classList.add('is-texting');
      if (window.visualViewport) visualViewport.addEventListener('resize', onVV);
      setTimeout(function () { focusEditedText(320); }, 30);
      return;
    }
    if (!TF) return;
    var t = TF;
    if (window.visualViewport) visualViewport.removeEventListener('resize', onVV);
    clearTimeout(t.vvT);
    root.classList.remove('is-texting');
    /* back to the whole page once the sheet and the keyboard have moved away */
    setTimeout(function back() {
      if (TF !== t || scene._editing) return;
      if (S.pointer) { setTimeout(back, 120); return; }   /* never under a finger that is already moving something */
      var from = scene.view();
      fit();
      var to = scene.view();
      S.fitting = true; scene.setView(from.zoom, from.panX, from.panY); S.fitting = false;
      animView(to.zoom, to.panX, to.panY, 300, function () { if (TF === t) { TF = null; S.autoFit = t.autoFit !== false; if (S.autoFit) fit(); if (!E.pop.hidden) { S.popShift = null; popReveal(E.pop); } } });   /* (Colour tapped while typing: what it colours shows above its sheet) */
    }, 300);   /* the sheet takes 0.28 s to come back */
  }

  /* While the page glides, a strip of the stage can show beside it: a press there is a press on empty canvas. */
  E.stage.addEventListener('pointerdown', function (e) {
    if (e.target !== E.stage || e.button !== 0) return;
    glideStop(true);
    if (scene.selection && scene.selection().length && !S.editing) scene.select([]);
  });
  E.sceneEl.addEventListener('pointerdown', function () { glideStop(true); S.pointer = true; E.mini.hidden = true; closePop({ keepFocus: true }); }, true);
  window.addEventListener('pointerup', function () {
    if (!S.pointer) return;
    S.pointer = false;
    setTimeout(settle, 0);
    /* Working on the canvas lowers the phone sheet to a peek, so the person sees what they touched. */
    if (S.tool !== 'crop') setTimeout(peekSheet, 0);
  });
  window.addEventListener('pointercancel', function () { if (!S.pointer) return; S.pointer = false; setTimeout(settle, 0); });
  lostTouch(function () { return !!S.pointer; }, function () { S.pointer = false; setTimeout(settle, 0); }, E.sceneEl);

  /* The logo and the menu's "JustEdit home" (a plain click; a new-tab click leaves this page as it is). */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-home]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    goHome(e, a);
  });
  /* The text bar while words are being typed. A press there used to take the focus from the words, which ended the typing and
     drew the bar again under the finger, so the button never got its click: the first tap on Font, Colour or More did
     nothing. The press leaves the focus alone; the click ends the typing first where what opens needs the room of the
     keyboard (Bold, Align and the like go on typing). */
  E.tool.addEventListener('mousedown', function (e) { if (S.editing && (isPhone() || coarse()) && e.target.closest('button, #sx-fsize')) e.preventDefault(); });
  E.tool.addEventListener('click', function (e) {
    if (!S.editing || !(isPhone() || coarse()) || !scene._commitEdit) return;
    var b = e.target.closest('[data-cmd]'), f = e.target.closest('#sx-fsize');
    if (f) { scene._commitEdit(true); f = E.tool.querySelector('#sx-fsize'); if (f) f.focus({ preventScroll: true }); }
    else if (b && !/^(textDone|bold|italic|underline|strike|align|list|size)(:|$)/.test(b.getAttribute('data-cmd'))) scene._commitEdit(true);
  }, true);
  root.addEventListener('click', function (e) {
    var p = e.target.closest('[data-panel-btn]');
    if (p) {
      var id = p.getAttribute('data-panel-btn');
      /* a rail item is "open" when its home panel is (Templates → Design, Edit photo → Adjust, Filters or Looks) */
      var inMore = !!p.closest('.sx-more-grid');
      if (S.panel === id || (!inMore && id !== 'more' && homeOf(S.panel, S.panelOpts) === id)) closePanel(); else openPanel(id);
      return;
    }
    var c = e.target.closest('[data-cmd]');
    if (c && !c.disabled) cmd(c.getAttribute('data-cmd'), c, e);
  });
  E.pop.addEventListener('click', function (e) {
    var tt = e.target.closest('[data-tips-toggle]');
    if (tt) { toggleTips(tt); return; }
    var c = e.target.closest('[data-cmd]');
    /* An item moved into the toolbar's More menu acts as if its own toolbar button was pressed (pops anchor on "More"). */
    if (c && !c.disabled && c.hasAttribute('data-from-more')) { var mb = liveAnchor(popAnchor) || popAnchor; closePop({ keepFocus: true }); cmd(c.getAttribute('data-cmd'), mb, e); return; }
    if (c && !c.disabled) cmd(c.getAttribute('data-cmd'), c, e);
    else if (e.target.closest('[data-theme-toggle]')) setTimeout(closePop, 0);
  });
  document.addEventListener('pointerdown', function (e) {
    if (E.pop.hidden) return;
    if (E.pop.contains(e.target) || (popAnchor && popAnchor.contains(e.target))) return;
    closePop({ keepFocus: true });
  });
  function holdBind() {
    function down(e) { var b = e.target.closest('[data-cmd="compareHold"]'); if (!b) return; e.preventDefault(); compareHold(true); }
    function up() { compareHold(false); }
    root.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
  }
  holdBind();

  /* drag & drop */
  var dragDepth = 0;
  function docPoint(cx, cy) {
    var r = E.sceneEl.getBoundingClientRect();
    return { x: (cx - r.left - S.view.panX) / S.view.zoom, y: (cy - r.top - S.view.panY) / S.view.zoom };
  }
  E.stage.addEventListener('dragenter', function (e) {
    var types = [].slice.call(e.dataTransfer.types || []);
    if (types.indexOf('Files') < 0 && types.indexOf('text/x-le-el') < 0 && types.indexOf('text/x-le-asset') < 0) return;
    e.preventDefault();
    dragDepth++;
    if (types.indexOf('Files') >= 0) E.drop.hidden = false;
  });
  E.stage.addEventListener('dragover', function (e) {
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    /* Over a template's photo a dropped picture takes its place (le-studio-collage.js drop hook): say so before the drop. */
    if (E.drop.hidden || !S.project) return;
    var at = docPoint(e.clientX, e.clientY), hit = scene.hitTest(at.x, at.y), l = hit && L(hit);
    var swap = !!(l && l.type === 'image' && l.slot && !(l.src && coversPage(l)));
    if (E.drop._swap === swap) return;
    E.drop._swap = swap;
    E.drop.classList.toggle('is-swap', swap);
    var t = E.drop.querySelector('strong'), s = E.drop.querySelector('span');
    if (t) t.textContent = swap ? 'Drop to replace this photo' : 'Drop to add';
    if (s) s.textContent = swap ? 'It takes the photo’s place and size. Undo brings the old one back.' : 'Photos become layers. A design file you saved (.jepack) opens as a design.';
  });
  E.stage.addEventListener('dragleave', function () { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) E.drop.hidden = true; });
  E.stage.addEventListener('drop', function (e) {
    e.preventDefault();
    dragDepth = 0;
    E.drop.hidden = true;
    var at = S.project ? docPoint(e.clientX, e.clientY) : null;
    var el = e.dataTransfer.getData('text/x-le-el');
    var asset = e.dataTransfer.getData('text/x-le-asset');
    var dropFiles = [].slice.call(e.dataTransfer.files || []);
    if (at && fire('drop', { at: at, el: el, asset: asset, files: dropFiles })) return;
    if (el) {
      try {
        var item = JSON.parse(el);
        if (item.kind === 'shape') addShape(item.id, at);
        else if (item.kind === 'svg') addSvg(item.id, at);
        else if (item.kind === 'text' && PANELS._textPreset) PANELS._textPreset(ctx, item.id, at);
      } catch (err) {}
      return;
    }
    if (asset) { if (S.mem[asset]) { if (!S.project) newBlankFromMeta(S.mem[asset].meta, true); else placeImage(asset, at); } return; }
    if (dropFiles.length) addFiles(dropFiles, { at: at });
  });
  document.addEventListener('paste', function (e) {
    var t = e.target;
    if (t && (/INPUT|TEXTAREA/.test(t.tagName) || t.isContentEditable)) return;
    var html = e.clipboardData && e.clipboardData.getData('text/html');
    if (html && html.indexOf('data-le-design=') > 0) { e.preventDefault(); cmd('pasteQr', html); return; }   /* a QR code copied from the QR tool: the editable element, not its picture */
    var files = e.clipboardData && e.clipboardData.files;
    if (files && files.length) { e.preventDefault(); addFiles([].slice.call(files)); return; }
    /* words copied from elsewhere: a text box of their own */
    var words = e.clipboardData && String(e.clipboardData.getData('text/plain') || '').replace(/\r/g, '').trim().slice(0, 3000);
    if (!words || !S.project || S.editing || !E.modal.hidden || (scene._clipboard && scene._clipboard.length)) return;
    e.preventDefault();
    addText({ text: words, size: words.length > 120 ? 28 : words.length > 40 ? 40 : 64, weight: words.length > 40 ? 500 : 700, align: words.length > 120 ? 'left' : 'center' });
  });

  /* keyboard */
  function typing(t) { return t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable); }
  window.addEventListener('keydown', function (e) {
    var t = e.target;
    var mod = e.ctrlKey || e.metaKey;
    var k = e.key;
    if (k === 'Escape') {
      if (!E.modal.hidden) { closeModal(); return; }
      if (!E.pop.hidden) { closePop(); return; }
      if (S.preview && S.preview.type !== 'compare') { cancelPreview(); return; }
      if (S.pick) { endPick(); return; }
      if (MODE.leaving) return;
      /* One Esc always leaves the active mode (its cancel, else its done): nobody gets stuck in a tool. */
      if (MODE.cur && !S.editing) { e.preventDefault(); modeLeave(MODE.cur.id, 'cancel'); return; }
      if (fire('escape', e)) return;
      if (typing(t) || S.editing || S.tool === 'crop') return;
      if (/^(pen|marker|highlighter|eraser)$/.test(S.tool)) { scene.setTool('select'); return; }
      if (!sel().length && S.panel) closePanel();
      return;
    }
    /* Ctrl+Z after moving a slider or ticking a box takes that change back: there is no typing there to undo. */
    var undoKey = mod && /^[zy]$/i.test(k) && t && t.tagName === 'INPUT' && /^(range|checkbox|radio|color|button)$/.test(t.type);
    if ((typing(t) && !undoKey) || S.editing) {
      if (mod && (k === 'b' || k === 'i' || k === 'u') && S.editing) {
        e.preventDefault();
        cmd(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline');
      }
      return;
    }
    if (!E.modal.hidden) return;
    if (fire('key', e)) return;
    /* Delete with the background layer selected, or with the page itself picked (a click on an empty part of it): the
       background picture, pattern or gradient goes and the plain colour stays. A held key never reaches past a layer. */
    if ((k === 'Delete' || k === 'Backspace') && !mod && !e.repeat && !MODE.cur && !(t && t.closest && t.closest('.sx-panel')) && (bgSelected() || (!sel().length && S.pageBg)) && bgRemovable()) { e.preventDefault(); removeBackground(); return; }
    if (k === 'Enter' && MODE.cur && !mod && MODE.cur.o.enter !== false && MODE.cur.o.done && !(t && t.closest && t.closest('button, a'))) { e.preventDefault(); modeLeave(MODE.cur.id, 'done'); return; }
    if (mod && (k === 's' || k === 'S')) { e.preventDefault(); checkpoint(); return; }
    if (mod && e.shiftKey && (k === 'e' || k === 'E')) { e.preventDefault(); setMode(xpOn() ? 'simple' : 'expert'); return; }
    if (mod && (k === 'e' || k === 'E')) { e.preventDefault(); openPanel('export'); return; }
    if (mod && (k === 'o' || k === 'O')) { e.preventDefault(); pickFiles('add'); return; }
    if (mod && k === '0') { e.preventDefault(); fit(); return; }
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); cmd('zoomIn'); return; }
    if (mod && k === '-') { e.preventDefault(); cmd('zoomOut'); return; }
    if (mod && one() && one().type === 'text' && (k === 'b' || k === 'i' || k === 'u')) { e.preventDefault(); cmd(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline'); return; }
    if (k === '?' || (k === '/' && e.shiftKey)) { e.preventDefault(); shortcuts(); return; }
    if (k === '\\' && !e.repeat) { compareHold(true); return; }
    var inScene = t === document.body || t === document.documentElement || E.sceneEl.contains(t);
    if (!inScene && root.contains(t)) {
      if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) scene.redo(); else scene.undo(); return; }
      if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); scene.redo(); return; }
      if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); cmd('dup'); return; }
      if ((k === 'Delete' || k === 'Backspace') && sel().length && !t.closest('.sx-panel')) { e.preventDefault(); cmd('del'); return; }
      /* A layers-panel row has focus: the scene's own keys (group, copy, paste, order) still belong to the selection. */
      if (mod && (k === 'g' || k === 'G')) { e.preventDefault(); if (e.shiftKey) { if (one()) cmd('ungroup'); } else if (sel().length > 1) cmd('group'); return; }
      if (mod && (k === 'c' || k === 'C') && sel().length) { e.preventDefault(); cmd('copy'); return; }
      if (mod && (k === 'v' || k === 'V') && scene._clipboard && scene._clipboard.length) { e.preventDefault(); cmd('paste'); return; }
      if (mod && !e.altKey && (e.code === 'BracketLeft' || e.code === 'BracketRight') && sel().length) { e.preventDefault(); var up = e.code === 'BracketRight', d2 = e.shiftKey ? (up ? 'front' : 'back') : (up ? 'forward' : 'backward'), o2 = sel().slice(); if (up) o2.reverse(); o2.forEach(function (id) { scene.order(id, d2); }); return; }
      if (!mod && !e.altKey && (k === '[' || k === ']') && sel().length) { e.preventDefault(); var dir = k === ']' ? 'forward' : 'backward', ord = sel().slice(); if (dir === 'forward') ord.reverse(); ord.forEach(function (id) { scene.order(id, dir); }); return; }
    }
    if (mod || e.altKey) return;
    if (k === 'Enter' && one() && one().type === 'text' && inScene) { e.preventDefault(); startTextEdit(one().id); return; }
    if (!S.project) return;
    var lk = k.toLowerCase();
    /* Letters typed in a row are words meant for a text box the click missed, not shortcuts: a key within 350 ms of
       the last letter is never a shortcut, and R, U, C, O, E, L and P wait 250 ms so the next letter can cancel them. T (new text
       that you type into) stays at once unless it comes mid-word. Said once, so the person knows where the words went. */
    var at = Date.now(), burst = k.length === 1 && at - keyBurst.last < 350;
    if (k.length === 1) keyBurst.last = at;
    if (keyBurst.timer && k.length === 1) { clearTimeout(keyBurst.timer); keyBurst.timer = 0; burst = true; }
    if (burst || e.repeat) {
      if (/^[trclpuoe]$/.test(lk) && !keyBurst.told) { keyBurst.told = true; toast(coarse() ? 'To type, tap words twice first, or press T for a new text box.' : 'To type, double-click a text box first, or press T for a new one.'); }
      return;
    }
    if (lk === 't') { e.preventDefault(); addText({ text: 'Your text', size: 64 }); setTimeout(function () { var o = one(); if (o) startTextEdit(o.id); }, 0); return; }
    var run = lk === 'r' || lk === 'u' ? function () { addShape('rectangle'); } : lk === 'c' || lk === 'o' || lk === 'e' ? function () { addShape('ellipse'); } : lk === 'l' ? function () { addShape('line'); } : lk === 'p' ? function () { openPanel('draw'); } : null;
    if (run) keyBurst.timer = setTimeout(function () { keyBurst.timer = 0; if (!S.editing) run(); }, 250);
  });
  var keyBurst = { last: 0, timer: 0, told: false };
  window.addEventListener('keyup', function (e) { if (e.key === '\\') compareHold(false); });

  /* eyedropper on canvas */
  function startPick(fn, hint) {
    S.pick = fn;
    E.pick.hidden = false;
    root.classList.add('is-picking');
    /* On its own, picking is a mode (the hint and Cancel on the mode bar). Picking a pen colour while drawing must not
       end the drawing, so inside another mode the hint stays on the pick layer and Esc still ends only the pick. */
    if (MODE.cur && MODE.cur.id !== 'pick') { E.pick.innerHTML = '<span class="sx-pick-hint">' + ic('pipette') + esc(hint || 'Tap the photo to pick a color') + '</span>'; return; }
    E.pick.innerHTML = '';
    modeEnter('pick', { label: hint || 'Tap the photo to pick a color', icon: 'pipette', cancel: endPick, keepSheet: true });
  }
  function endPick() { S.pick = null; E.pick.hidden = true; root.classList.remove('is-picking'); modeEnded('pick'); }
  E.pick.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var c = E.sceneEl.querySelector('canvas.le-view');
    var fn = S.pick;
    endPick();
    if (!c || !fn) return;
    var r = c.getBoundingClientRect();
    var px = Math.round((e.clientX - r.left) * c.width / r.width), py = Math.round((e.clientY - r.top) * c.height / r.height);
    var d = c.getContext('2d').getImageData(clamp(px, 0, c.width - 1), clamp(py, 0, c.height - 1), 1, 1).data;
    fn('#' + [d[0], d[1], d[2]].map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join(''));
  });

  /* theme + resize */
  new MutationObserver(function () {
    try {
      var bg = getComputedStyle(E.sceneEl).getPropertyValue('--sx-workspace') || getComputedStyle(document.documentElement).getPropertyValue('--bg');
      if (getComputedStyle(document.documentElement).getPropertyValue('--stage')) bg = 'rgba(0,0,0,0)'; /* the surround is CSS (var(--stage)) */
      if (bg && bg.trim()) { scene._workspace = bg.trim(); scene._dirty = true; }
    } catch (e) {}
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  /* In Expert the artboard stays where it is on screen when a panel opens or closes (as in Figma and Illustrator):
     the view pans by however far the canvas moved instead of fitting again. */
  function anchorView() {
    var r = E.sceneEl.getBoundingClientRect(), xp = xpOn() && !!(LE.expert && LE.expert.active && LE.expert.active()), a = S.anchor;
    S.anchor = { x: r.left, y: r.top, xp: xp };
    if (!xp || !a || !a.xp || !S.project) return false;
    var dx = r.left - a.x, dy = r.top - a.y;
    if (dx || dy) { var v = scene.view(); S.fitting = true; scene.setView(v.zoom, v.panX - dx, v.panY - dy); S.fitting = false; }
    return true;
  }
  if (window.ResizeObserver) new ResizeObserver(function () {
    if (!anchorView() && S.autoFit) {
      if (GLIDE && Date.now() - GLIDE.at < 600) glideFit();   /* a panel opened or closed: fit now and glide (glideMark) */
      else { GLIDE = null; clearTimeout(S.roT); S.roT = setTimeout(function () { if (!holdView()) fit(); }, 30); }
    }
    placeMini(); placePop();
  }).observe(E.stage);
  if (window.ResizeObserver) new ResizeObserver(function () { fitToolbarSoon(); }).observe(E.tool);
  /* A font that arrives changes button widths (the font button shows its own face): fit once more. */
  try { if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { S.tbFit = null; fitToolbarSoon(); }); } catch (e) {}
  window.addEventListener('resize', debounce(function () {
    if (S.panel && isPhone()) { if (sheetOn()) { S.sheet = S.sheet || 'half'; root.classList.add('sheet-open'); root.setAttribute('data-sheet', S.sheet); sheetDrv.jump(sheetSnaps()[S.sheet]); } else openSheet(S.sheet || 'half'); } else if (!isPhone()) closeSheet();
    placePop(); fitRail(); fitToolbar(); placeToast();
    panelSettleSoon(PM_REST);
  }, 150));

  window.addEventListener('beforeunload', function (e) {
    if (S.dirty && S.project) { saveNow(); e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushSave(); });
  window.addEventListener('pagehide', flushSave);

  /* A photo the person added, as opposed to a working mask (cut-out masks are assets named "background-*",
     the convention the cut-out module documents, and are referenced from layer.cutout.asset). Every photo picker
     (collage slots, replace, uploads) should list only these. Takes an asset id or an asset meta object. */
  function isUserPhoto(a) {
    var p = S.project;
    var id = typeof a === 'string' ? a : a && a.id;
    var m = typeof a === 'string' ? (p && p.assets && p.assets[a]) || (S.mem[a] && S.mem[a].meta) : a;
    if (!m || !id) return false;
    if (/^background-/.test(m.name || '') || m.role === 'mask') return false;
    if (/^3d-[a-z0-9-]+\.webp$/.test(m.name || '')) return false;   /* the still picture of a 3D object (le-studio-3d.js) */
    if (/^map-[a-z0-9-]+\.png$/.test(m.name || '')) return false;   /* a map's picture (le-studio-maps.js) */
    var asMask = function (l) { return !!(l && l.cutout && (l.cutout.asset === id || l.cutout.base === id)); };
    if (scene.layers().some(asMask)) return false;
    return !(p && (p.pages || []).some(function (pg) { return (pg.layers || []).some(asMask); }));
  }

  /* ---------- Modes: one full-canvas mode at a time, always easy to leave ----------
     A mode (crop, draw, cut-out refine, precise cut-out tools, retouch, redact...) calls
       modes.enter(id, { label, done: fn, cancel: fn|null, doneLabel, cancelLabel, hint, icon, bar, enter, keepSheet })
     and modes.ended(id) when it closes itself. Entering a mode first finishes the current one with its done().
     A mode with nothing to confirm (pick a colour, draw one redaction) passes only cancel: the bar then shows Cancel alone
     and Enter does nothing. On a phone, entering lowers the sheet to a peek so the canvas is usable (keepSheet: true opts out).
     The registry draws one bar on the canvas (label, Cancel, Done) that never overflows into a menu; Esc runs cancel()
     (done() when there is no cancel); modes.toggle(id, start) is what a tool button calls, so a second click leaves.
     window.LEStudioModes = ctx.modes: enter, leave(id?, 'done'|'cancel'), ended, toggle, active, update. */
  var MODE = { cur: null, leaving: false, bar: null };
  function modeBar() {
    if (MODE.bar) return MODE.bar;
    var b = document.createElement('div');
    b.className = 'sx-modebar';
    b.setAttribute('role', 'toolbar');
    b.hidden = true;
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.addEventListener('click', function (e) {
      var t = e.target.closest('[data-mode-act]');
      if (!t || !MODE.cur) return;
      e.stopPropagation();
      modeLeave(MODE.cur.id, t.getAttribute('data-mode-act'));
    });
    E.stage.appendChild(b);
    MODE.bar = b;
    return b;
  }
  function paintModeBar() {
    var b = modeBar(), m = MODE.cur, was = !b.hidden;
    paintModeBarIn(b, m);
    if (was !== !b.hidden) modeRefit();
  }
  function paintModeBarIn(b, m) {
    root.toggleAttribute('data-mode', !!m);
    if (m) root.setAttribute('data-mode', m.id);
    backSoon();
    if (!m || m.o.bar === false) { b.hidden = true; b.innerHTML = ''; return; }
    var o = m.o;
    b.setAttribute('aria-label', (o.label || 'Mode') + ': finish or cancel');
    b.innerHTML = '<span class="sx-modebar-t">' + (o.icon ? ic(o.icon) : '') + '<span>' + esc(o.label || 'Editing') + '</span></span>' +
      (o.hint ? '<span class="sx-modebar-hint">' + esc(o.hint) + '</span>' : '') +
      (o.cancel ? '<button type="button" class="sx-modebar-btn' + (o.done ? '' : ' is-only') + '" data-mode-act="cancel" title="' + esc((o.cancelLabel || 'Cancel') + ' (Esc)') + '">' + ic('x') + '<span>' + esc(o.cancelLabel || 'Cancel') + '</span></button>' : '') +
      (o.done || !o.cancel ? '<button type="button" class="sx-modebar-btn is-primary" data-mode-act="done" title="' + esc((o.doneLabel || 'Done') + (o.cancel ? ' (Enter)' : ' (Esc)')) + '">' + ic('check') + '<span>' + esc(o.doneLabel || 'Done') + '</span></button>' : '');
    b.hidden = false;
  }
  /* Refit when the bar comes or goes, unless the person has zoomed or panned themselves. */
  /* At once, not on a timer: a stroke that starts right after the mode would otherwise land before the view moves. */
  function modeRefit() { if (S.autoFit && S.project) fit(); }
  function modeEnter(id, o) {
    o = o || {};
    if (MODE.cur && MODE.cur.id === id) { MODE.cur.o = o; paintModeBar(); return; }
    if (MODE.cur) modeLeave(MODE.cur.id, 'done');
    MODE.cur = { id: id, o: o, at: Date.now() };
    paintModeBar();
    if (!o.keepSheet) peekSheet();
    fire('mode', { id: id, on: true });
  }
  /* Leave the mode through its own done/cancel. Re-entrant safe: the mode's own close calls ended(), which is then a no-op. */
  function modeLeave(id, how) {
    var m = MODE.cur;
    if (!m || (id && m.id !== id)) return false;
    MODE.cur = null;
    paintModeBar();
    var f = how === 'cancel' && m.o.cancel ? m.o.cancel : (m.o.done || m.o.cancel);
    MODE.leaving = true;
    try { if (f) f(); } catch (err) { if (window.console) console.error(err); } finally { MODE.leaving = false; }
    fire('mode', { id: m.id, on: false, how: (how === 'cancel' || !m.o.done) && m.o.cancel ? 'cancel' : 'done' });
    return true;
  }
  function modeEnded(id) { if (MODE.cur && (!id || MODE.cur.id === id)) { var was = MODE.cur.id; MODE.cur = null; paintModeBar(); fire('mode', { id: was, on: false, how: 'ended' }); } }
  function modeToggle(id, start) { if (MODE.cur && MODE.cur.id === id) { modeLeave(id, 'done'); return false; } if (start) start(); return true; }
  var modes = {
    enter: modeEnter, leave: modeLeave, ended: modeEnded, toggle: modeToggle,
    active: function () { return MODE.cur ? MODE.cur.id : null; },
    update: function (id, o) { if (MODE.cur && MODE.cur.id === id) { MODE.cur.o = Object.assign({}, MODE.cur.o, o); paintModeBar(); } }
  };
  window.LEStudioModes = modes;
  /* While a mode is on, Delete, Backspace and the arrows belong to it: the design engine's own window handler would delete or
     nudge the selected layer (a photo vanished on Backspace while drawing). The mode's key hooks still get them first.
     Crop keeps the engine's keys; the cut-out modes guard their own keys in the capture phase. */
  window.addEventListener('keydown', function (e) {
    var m = MODE.cur;
    if (!m || m.id === 'crop' || /^cutout-/.test(m.id) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!/^(Delete|Backspace|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(e.key)) return;
    var t = e.target;
    if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    /* Only keys aimed at the page or the canvas: a focused control (a path handle, a list) keeps its own arrow keys. */
    if (t && t !== document.body && t !== document.documentElement && t !== E.sceneEl && t.closest && t.closest('button, a, [tabindex], [role]')) return;
    if (!E.modal.hidden || S.editing) return;
    if (/^expert:/.test(m.id)) { var XT = LE.expert && LE.expert.tools; if (XT && XT.handleKey) XT.handleKey(e); }
    else fire('key', e);
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  /* Crop and draw are core modes: the engine's tool decides, the registry follows it. */
  scene.on('tool', function (e) {
    var t = e.tool;
    /* The engine has already switched: drop the old core mode first, so entering the new one does not run its done(). */
    if (t !== 'crop') modeEnded('crop');
    if (!/^(pen|marker|highlighter|eraser|draw)$/.test(t)) modeEnded('draw');
    if (t === 'crop') { var cl = one(); modeEnter('crop', { label: cl && cl.slot ? 'Frame photo' : 'Crop', icon: 'crop', done: function () { cmd('cropDone'); }, cancel: function () { cmd('cropCancel'); } }); }
    /* The draw module's tool ('draw') keeps its panel open when put down; the older pens close theirs. */
    else if (t === 'draw') modeEnter('draw', { label: 'Draw', icon: 'pen', done: function () { if (scene.tool() === 'draw') scene.setTool('select'); } });
    else if (/^(pen|marker|highlighter|eraser)$/.test(t)) modeEnter('draw', { label: 'Draw', icon: 'pen', done: function () { cmd('drawDone'); } });
  });

  /* ---------- Back closes what is open (touch screens) ----------
     The phone's Back (Android's button and gesture, Safari's edge swipe, the installed app's) used to leave the studio
     with a sheet or a dialog still open. While anything lies over the editor (the sheet on a phone, a popover, a dialog,
     a mode on the canvas, a tool's own full-screen box, words being typed) one extra history entry is kept; Back takes that
     entry and closes the top thing the way Escape does, and the entry is put back while something is still open. When
     everything was closed another way the entry is taken back quietly, so the next Back leaves as it always did.
     One entry at most; the address never changes; nothing else that listens for Back hears these steps. */
  var BACK = { n: 0, id: 0, armed: false, undo: false, t: 0, idle: 0, closes: 0 };
  function backOn() { return isPhone() || coarse(); }
  function overBoxes() {
    var out = [], kids = [].slice.call(document.body.children).concat([].slice.call(root.children));
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (n === root || n === E.panel || n === E.pop || n === E.modal || n === E.toast || n.hidden || n.id === 'sx-panel-keep') continue;
      if (/^(SCRIPT|STYLE|LINK|INPUT|HEADER|NAV|MAIN|A)$/.test(n.tagName) || /(^|\s)(le-fb|le-wave|le-orb|sx-coach|skip|le-first)/.test(n.className || '')) continue;
      var cs = getComputedStyle(n);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility !== 'visible' || cs.pointerEvents === 'none') continue;
      var r = n.getBoundingClientRect();
      if (r.width * r.height < innerWidth * innerHeight * 0.08) continue;
      out.push(n);
    }
    return out;
  }
  function overDialog() { var l = document.querySelectorAll('dialog[open]'); return l.length ? l[l.length - 1] : null; }
  function overSig() {
    return [S.panel && isPhone() ? S.panel : '', E.pop.hidden ? 0 : 1, E.modal.hidden ? 0 : 1, MODE.cur ? MODE.cur.id : '', S.editing ? 1 : 0, document.querySelectorAll('dialog[open]').length, overBoxes().length].join('|');
  }
  function overAny() { return overSig() !== '|0|0||0|0|0'; }
  function backSync() {
    if (!backOn() || BACK.undo) return;
    var open = overAny();
    if (open && BACK.dead === overSig()) open = false;   /* Back could not close this: it is not held on to */
    else if (!open) BACK.dead = '';
    clearTimeout(BACK.idle);
    if (open && !BACK.armed) {
      try { BACK.id = Date.now() + '.' + (++BACK.n); history.pushState({ leLayer: BACK.id }, '', location.href); BACK.armed = true; } catch (e) {}
    } else if (!open && BACK.armed) {
      /* closed another way: the entry goes too, once the page has been quiet for a moment (a tab changed is close, then open) */
      BACK.idle = setTimeout(function () {
        if (!BACK.armed || BACK.undo || overAny()) return;
        if (!(history.state && history.state.leLayer === BACK.id)) { BACK.armed = false; return; }   /* something else is on top of it: leave it */
        BACK.armed = false; BACK.undo = true;
        try { history.back(); } catch (e) { BACK.undo = false; }
        setTimeout(function () { BACK.undo = false; }, 1500);   /* never left waiting for a popstate that does not come */
      }, 1200);
    }
  }
  function backSoon() { if (!BACK) return; clearTimeout(BACK.t); BACK.t = setTimeout(function () { backSync(); BACK.t = setTimeout(backSync, 700); }, 80); }
  /* The top thing closes as Escape closes it; where a box has no Escape of its own, its Close button; then what the studio knows. */
  function backClose() {
    var before = overSig(), dlg = overDialog(), boxes = overBoxes(), top = boxes[boxes.length - 1];
    BACK.closes++;
    if (dlg) {
      var cv = new Event('cancel', { cancelable: true });
      dlg.dispatchEvent(cv);
      if (!cv.defaultPrevented && dlg.open) { try { dlg.close(); } catch (e) {} }
      if (overSig() !== before) return;
    }
    var target = !E.modal.hidden ? E.modal : !E.pop.hidden ? E.pop : top || document.body;
    try { target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true })); } catch (e) {}
    if (overSig() !== before) return;
    if (!E.modal.hidden) { closeModal(); return; }
    if (!E.pop.hidden) { closePop(); return; }
    if (top) {
      var x = top.querySelector('[data-close], [data-act="close"], [data-act="cancel"], [aria-label="Close"], [aria-label="Cancel"], .sx-pop-x, .pk-close');
      if (!x) x = [].slice.call(top.querySelectorAll('button')).filter(function (b) { return /^(close|cancel|back|done)$/i.test((b.textContent || '').trim()); })[0];
      if (x) { x.click(); return; }
    }
    if (MODE.cur) { modeLeave(MODE.cur.id, 'cancel'); return; }
    if (S.editing && scene._commitEdit) { scene._commitEdit(true); return; }
    if (S.panel && isPhone()) closePanel();
  }
  window.addEventListener('popstate', function (e) {
    var here = e.state && e.state.leLayer;
    if (BACK.undo) { BACK.undo = false; e.stopImmediatePropagation(); panelUrl(S.panel); backSoon(); return; }   /* our own step back */
    if (!BACK.armed) { if (here) { BACK.armed = true; BACK.id = here; } return; }                /* forward onto the entry again */
    if (here === BACK.id) return;                                                               /* a step above ours */
    BACK.armed = false;
    e.stopImmediatePropagation();
    if (overAny()) {
      var sig0 = overSig();
      guard('back', backClose);
      setTimeout(function () { if (overSig() === sig0) BACK.dead = sig0; panelUrl(S.panel); }, 400);
    }
    backSoon();
  });
  if (history.state && history.state.leLayer) { BACK.armed = true; BACK.id = history.state.leLayer; }   /* reloaded on the entry */
  ['click', 'keyup', 'pointerup'].forEach(function (n) { document.addEventListener(n, backSoon, true); });
  var BACK_API = { state: function () { return { armed: BACK.armed, open: overAny(), sig: overSig(), closes: BACK.closes }; }, sync: backSync };

  /* ---------- Context for panels ---------- */
  var ctx = {
    S: S, scene: scene, LE: LE, E: E, ic: ic, esc: esc, h: h, ui: ui, clamp: clamp, clone: clone, debounce: debounce, fmtBytes: fmtBytes,
    SIZES: SIZES, PALETTE: PALETTE, GRADIENTS: GRADIENTS, SHADOWS: SHADOWS, ADJ: ADJ,
    isPhone: isPhone, isTablet: isTablet, reduced: reduced, L: L, sel: sel, one: one, doc: doc, studio: studio, baseLayer: baseLayer, targetImage: targetImage,
    patch: patch, gesture: gesture, batch: batch, replaceDoc: replaceDoc, fit: fit, cssFill: cssFill, paintSwatch: paintSwatch, syncSwatches: syncSwatches,
    openPanel: openPanel, editFrom: editFrom, closePanel: closePanel, renderPanel: renderPanel, editPhoto: editPhoto, renderToolbar: renderToolbar, toast: toast, openPop: openPop, closePop: closePop,
    openModal: openModal, modalFoot: modalFoot, closeModal: closeModal, shortcuts: shortcuts, colorPop: colorPop, cmd: cmd, docColors: docColors, addRecent: addRecent,
    addText: addText, addLayers: addLayers, addShape: addShape, addSvg: addSvg, shapeList: shapeList, shapeSpec: shapeSpec, isOpenShape: isOpenShape,
    placeImage: placeImage, applyMask: applyMask, setBackground: setBackground, setAsBackground: setAsBackground, removeBackground: removeBackground, bgRemovable: bgRemovable, bgSource: bgSource, isBgLayer: isBgLayer, coverCrop: coverCrop, rememberEl: rememberEl,
    releasePhotos: releasePhotos,
    keptPanels: function () { return { epoch: KEEP.epoch, kept: KEEP.list.map(function (k) { return k.id; }), why: KEEP.why || '' }; },   /* tests and the bench read this */
    /* The panel state machine, for tests and for fault finding (docs/PANELS.md): check(rest) lists what on the page
       disagrees with the state; state() is the state and its counters; live(gen) says whether a request is still the
       current one (for work that comes back later). */
    backLayer: BACK_API,
    panels: {
      check: function (rest) { return panelCheck(rest !== false); },
      state: function () { return { panel: S.panel, sheet: isPhone() && S.panel ? S.sheet : null, gen: PM.gen, pending: PM.pending, busy: panelBusy(), times: PM.times.slice(), repairs: PM.repairs, errors: PM.errors, log: PM.log.slice() }; },
      gen: function () { return PM.gen; },
      live: function (gen) { return PM.gen === gen; },
      settle: function () { clearTimeout(PM.dog); panelSettle(); return panelCheck(true); }
    },
    addedToast: addedToast, frameTarget: frameTarget, coversPage: coversPage, inView: inView, photosChanged: photosChanged, adding: function () { return (S.adding || []).slice(); },
    pickFiles: pickFiles, addFiles: addFiles, ingest: ingest, isUserPhoto: isUserPhoto, replaceImage: replaceImage, openReplace: openReplace, thumbUrl: thumbUrl, mem: S.mem, startCrop: startCrop, cropRatio: cropRatio, startTextEdit: startTextEdit,
    size: {
      preview: previewSize, commit: commitSize, cancel: cancelPreview, apply: applySizeNow, reset: resetSize, revert: revertSize, compare: compareSizes, compute: computeResize,
      source: resizeSource, opts: sizeOpts, setChain: function (v) { S.chain = !!v; }, chain: function () { return S.chain; }
    },
    newDesign: newDesign, newFromPhoto: newFromPhoto, useSample: useSample, openProject: openProject, startProject: startProject, importProject: importProject,
    exportProject: exportProject, checkpoint: checkpoint, previewVersion: previewVersion, saveNow: saveNow, syncProject: syncProject, markDirty: markDirty,
    showStart: showStart, hideStart: hideStart, artboard: artboard, hiddenRender: hiddenRender, lookSteps: lookSteps, recipeLook: recipeLook, compareHold: compareHold,
    setDraw: setDraw, stopDraw: stopDraw, exportImage: exportImage, estimate: estimate, maxScale: maxScale, download: download, safeName: safeName,
    startPick: startPick, endPick: endPick, addPage: addPage, switchPage: switchPage, fontCss: fontCss, lsGet: lsGet, lsSet: lsSet, resetLayer: resetLayer, exportPages: exportPages,
    deletePage: deletePage, loadPage: loadPage, paintChips: function () { if (E.chips) { E.chips._key = ''; paintChips(); } }, center: center, svgAspect: svgAspect, docPoint: docPoint, renderFoot: renderFoot, placeMini: placeMini,
    modes: modes, fire: fire, I: I, newId: newId, colorPopBasic: colorPopBasic, renderHead: renderHead, placePop: placePop, toHex: toHex, onHistory: onHistory,
    /* Shell patterns (docs/DESIGN.md "Studio shell patterns"). */
    sheet: sheet, coarse: coarse, say: say, openTool: openTool, railItems: railItems, renderRail: renderRail, fitToolbar: fitToolbar,
    placeToast: placeToast, releaseUrls: releaseUrls, coach: coachMark, photoTo: photoTo,
    /* WP1 IA: where a clicked-in element lands; which rail item a panel lives under; the ?tool= alias table (read-only use) */
    freeSpot: freeSpot, homeOf: homeOf, toolMap: function () { return TOOL_MAP; },
    /* Round 4: the action registry the More menus and the right-click menu share (le-studio-ctxmenu.js) */
    actions: objectActions, miniShown: miniShown,
    /* Round 6: the info tips switch (app menu and Settings share it) */
    tips: { on: tipsOn, set: setTips }
  };
  window.LEStudio = ctx;

  function fontCss(f) { return LE.fonts && LE.fonts.css ? LE.fonts.css(f) : '"' + f + '", sans-serif'; }

  /* ---------- Expert mode boot hook (docs/EXPERT-UI.md): the workspace in assets/js/expert/ loads on the first switch ---------- */
  (window.LE_SUPPORT_DEFS = window.LE_SUPPORT_DEFS || []).push({ id: 'expert.workspace', name: 'Expert mode', group: 'Design Studio', needs: ['canvas-2d'], wants: ['webgl2', 'pointer-fine', 'device-memory-4gb'], memoryMB: 400 });
  var XP_JS = new URL('../assets/js/expert/expert.js', location.href).href;
  function xpOn() { return root.classList.contains('is-expert'); }
  function xpData(l) { return l && (l.type === 'adjust' || (l.fx && l.fx.length) || (l.mask && l.mask.parts) || l.retouch); }
  function modeSeg() { var x = xpOn(), tt = window.IT && IT.tt ? IT.tt : function (k, en) { return en; }; return '<span class="sx-mode" role="group" aria-label="' + tt('mode.label', 'Workspace') + '" data-i18n-attr="aria-label:mode.label"><button type="button" data-cmd="mode:simple" aria-pressed="' + !x + '" title="Simple mode (Ctrl Shift E)" data-i18n="mode.simple">' + tt('mode.simple', 'Simple') + '</button><button type="button" data-cmd="mode:expert" aria-pressed="' + x + '" title="Expert mode (Ctrl Shift E)" data-i18n="mode.expert">' + tt('mode.expert', 'Expert') + '</button></span>'; }
  /* Expert is not offered under 768 px (spec §5.5): the View menu says why. */
  function xpAllowed() { return !isPhone(); }
  function setMode(m, boot) {
    if (m === 'expert' && !xpAllowed()) { if (!boot) toast('Expert needs a larger screen.'); return Promise.resolve(); }
    if (!boot) lsSet('le-studio-mode', m);
    var paint = function () { E.head.querySelectorAll('[data-cmd^="mode:"]').forEach(function (b) { var c = b.getAttribute('data-cmd'); b.setAttribute('aria-pressed', String(c === 'mode:toggle' ? xpOn() : c === 'mode:' + (xpOn() ? 'expert' : 'simple'))); }); renderToolbar(); };
    if (m !== 'expert') { if (LE.expert) LE.expert.leave(); paint(); return Promise.resolve(); }
    var go = function () { return LE.lazy(XP_JS).then(function () { return LE.expert.enter(ctx); }).then(paint, function (err) { console.error(err); toast('Expert mode could not load. Check your connection and try again.'); }); };
    return LE.support ? LE.support.gate('expert.workspace', { title: 'Expert mode', run: go, onCancel: paint }) : go();
  }
  ctx.mode = setMode;
  (PANELS._cmds = PANELS._cmds || {}).mode = function (c, arg) { closePop(); setMode(arg === 'toggle' ? (xpOn() ? 'simple' : 'expert') : arg); };
  (HOOKS['toolbar-add'] = HOOKS['toolbar-add'] || []).push(function (c, kind, l) { if (!xpOn() && xpData(l)) return '<button type="button" class="sx-tb sx-tb-chip sx-xp-mark" data-cmd="mode:expert" data-pri="2" title="Open in Expert">Edited in Expert</button>'; });
  (HOOKS.ready = HOOKS.ready || []).push(function () {
    var u = new URL(location.href), q = u.searchParams.get('mode'), dl = {}, had = !!q;
    /* Deep links (docs/EXPERT-UI.md "Links"): &tab, &tool, &add belong to ?mode=expert; ?open=raw|hdr works in both workspaces. Read once. */
    ['tab', 'tool', 'add', 'cat', 'open'].forEach(function (k) {
      var v = u.searchParams.get(k);
      if (v && (k === 'open' ? /^(raw|hdr)$/.test(v) : q === 'expert' && !(k === 'tool' && TOOL_MAP[v]))) { dl[k] = v; u.searchParams.delete(k); had = true; }
    });
    if (had) { u.searchParams.delete('mode'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
    if (dl.open && rawCmd(dl.open === 'raw' ? 'rawOpen' : 'hdrMerge')) {
      /* A file chooser needs a click: one is offered when the page was opened by a link, without one. */
      var oc = function () { PANELS._cmds[dl.open === 'raw' ? 'rawOpen' : 'hdrMerge'](ctx); };
      if (navigator.userActivation && navigator.userActivation.isActive) oc();
      else toast(dl.open === 'raw' ? 'Open a camera RAW photo.' : 'Merge 2 to 9 bracketed photos into one HDR picture.', { action: { label: dl.open === 'raw' ? 'Choose a photo' : 'Choose photos', fn: oc }, ms: 15000 });
    }
    /* A link (?mode=expert) opens Expert for this visit; only the person's own switch is remembered. */
    /* A phone stays in Simple: say so, or a person who tapped "Reshape a photo" on a guide page lands with no word why. */
    if (q === 'expert' && !xpAllowed() && !dl.open) toast('Expert mode needs a tablet or computer, so the simple editor is open. Edit photo has the everyday fixes.', { ms: 9000 });
    if ((q || lsGet('le-studio-mode', 'simple')) === 'expert') Promise.resolve(setMode('expert', true)).then(function () { if ((dl.tab || dl.tool || dl.add || dl.cat) && LE.expert && LE.expert.links) LE.expert.links(dl); });
    else if (S.project && scene.layers().some(xpData)) toast('This design has Expert edits.', { action: { label: 'Open in Expert', fn: function () { setMode('expert'); } }, ms: 6000 });
  });

  /* ---------- Boot ---------- */
  /* Every public ?tool= name and More-sheet shortcut → [panel or rail id, opts]. Old names map to their new homes (spec §5.1,
     WP1): adjust / filters / recipes → Edit photo on that tab, uploads → Photos, design → Templates, fields → Apps › Fill
     from a list, projects → Your designs. tests/shell-ia.test.js checks every alias below. */
  var TOOL_MAP = {
    /* the new rail ids */
    templates: 'templates', photos: 'photos', photo: 'photo', 'edit-photo': 'photo', looks: ['photo', { tab: 'looks' }], 'free-photos': ['photos', { tab: 'free' }], 'your-designs': 'projects',
    /* old names, now living elsewhere */
    adjust: ['photo', { tab: 'adjust' }], color: ['photo', { tab: 'adjust' }], blur: ['photo', { tab: 'adjust' }], crop: ['photo', { tab: 'adjust', crop: true }],
    filters: ['photo', { tab: 'filters' }], recipes: ['photo', { tab: 'looks' }], uploads: 'photos', stock: ['photos', { tab: 'free' }],
    design: 'templates', layouts: ['templates', { tab: 'layouts' }], fields: ['apps', { app: 'fields' }], projects: 'projects',
    rotate: ['layers', { tab: 'arrange' }], effects: 'effects',
    frame: ['elements', { tab: 'frames' }], frames: ['elements', { tab: 'frames' }], shapes: 'elements', elements: 'elements', icons: ['elements', { tab: 'icons' }],
    stickers: ['elements', { tab: 'stickers' }], emoji: ['elements', { tab: 'emoji' }], text: 'text', fonts: 'fonts', meme: ['apps', { app: 'meme' }],
    art: 'art', 'photo-to-art': 'art', sketch: ['art', { group: 'sketch' }], painting: ['art', { group: 'painting' }], cartoon: ['art', { group: 'more' }],
    watermark: ['apps', { app: 'watermark' }], collage: ['apps', { app: 'collage' }], contact: ['apps', { app: 'contact' }], palette: ['apps', { app: 'palette' }],
    metadata: ['apps', { app: 'metadata' }], compare: ['apps', { app: 'compare' }], batch: ['apps', { app: 'batch' }], upscale: ['apps', { app: 'upscale' }], erase: ['apps', { app: 'erase' }], 'object-remover': ['apps', { app: 'erase', start: true }], enhance: ['apps', { app: 'enhance', start: true }], 'photo-enhancer': ['apps', { app: 'enhance', start: true }],
    background: 'background', gradient: ['background', { tab: 'gradients' }], gradients: ['background', { tab: 'gradients' }], 'gradient-maker': ['background', { tab: 'gradients', edit: true }], draw: 'draw', layers: 'layers', position: ['layers', { tab: 'arrange' }], export: 'export', download: 'export', bulk: 'bulk', chart: 'chart',
    resize: ['design', { tab: 'sizes' }], social: ['design', { tab: 'sizes' }], 'earlier-sizes': ['design', { tab: 'history' }], history: 'history',
    apps: 'apps', settings: 'settings', edit: 'edit',
    brand: 'brand', cutout: 'cutout', 'remove-background': 'cutout', redact: 'redact', thumbnail: ['apps', { app: 'thumbnail' }],
    /* the /photo/ hub's quick job: Edit photo › Effects, opened on Blur background */
    'blur-background': ['photo', { page: 'effects', focus: 'photo', fx: 'blurbg' }],
    make: ['apps', { app: 'make' }], makers: ['apps', { app: 'make' }], 'export-sizes': ['export', { tab: 'sizes' }],
    carousel: ['export', { tab: 'slides' }], slides: ['export', { tab: 'slides' }], replay: ['export', { tab: 'replay' }],
    share: ['export', { tab: 'image' }], 'design-file': 'projects', privacy: ['apps', { app: 'privacy' }]
  };
  /* Apps' Fill from a list, Privacy and Brand kit tiles are drawn by the Apps panel (WP4, le-studio-panels-more.js); APP_PANELS above
     keeps ?tool=fields and openPanel('apps', { app: 'fields' | 'privacy' | 'brand' }) opening those panels. */
  /* Open a tool by its public name (?tool= names, the More sheet's shortcuts). */
  function openTool(t) {
    var m = TOOL_MAP[t];
    if (!m) { if (PANELS[t] && t.charAt(0) !== '_') openPanel(t); return; }
    /* Crop on a phone (the search): the crop, not the Adjust sheet over the half of the picture being cropped */
    if (isPhone() && S.project && typeof m !== 'string' && m[1] && m[1].crop) { var ci = targetImage(); if (ci) { startCrop(ci.id); return; } }
    openPanel(typeof m === 'string' ? m : m[0], typeof m === 'string' ? {} : Object.assign({}, m[1]));
  }
  function applyToolParam() {
    var t = new URLSearchParams(location.search).get('tool');
    if (t === 'shape-studio') { cmd('shapeLab'); return; }   /* the Shape studio dialog (le-studio-shapelab.js) */
    if (t === 'mockup' || t === 'mockup-studio') { cmd('mockupLab'); return; }   /* the Mockup studio dialog (le-studio-mockuplab.js) */
    if (t === 'pen' || t === 'trace') { if ((PANELS._cmds || {})[t === 'pen' ? 'penStart' : 'trace']) cmd(t === 'pen' ? 'penStart' : 'trace'); return; }   /* vector shapes: the pen tool (le-studio-pen.js), Trace to vector (le-studio-trace.js) */
    if (t === 'rebus-designer') { cmd('wordArt:rebus'); return; }
    if (/^word-art(-[a-z0-9]+)?$/.test(t || '')) { cmd(t === 'word-art' ? 'wordArt' : 'wordArt:' + t.slice(9)); return; }   /* the Word art studio dialog, or one of its styles (le-studio-wordartlab.js) */
    if (!t || !TOOL_MAP[t]) return;
    /* A link to a search or a kind of template ("Make an invitation") opens the one big gallery over the start screen, not
       a second, narrow one beside it. On a phone the panel is the full page already. */
    if (t === 'templates' && !S.project && !isPhone() && /[?&](q|cat|size)=/.test(location.search) && LE.modules && LE.modules.need) {
      LE.modules.need('templates').then(function () { if (S.project || !LE.templates.openGallery()) openPanel('templates'); }).catch(function () { openPanel('templates'); });
      return;
    }
    /* in Expert mode ?tool=gradient is the Gradient mask tool (expert/links.js), not the page's gradient background */
    if (t === 'gradient' && new URLSearchParams(location.search).get('mode') === 'expert') return;
    var m = TOOL_MAP[t];
    var id = typeof m === 'string' ? m : m[0];
    var opts = typeof m === 'string' ? {} : Object.assign({}, m[1]);
    /* ?tool=free-photos&q=beach (the site search): the photos open on those words. */
    if (id === 'photos') { var pq = (new URLSearchParams(location.search).get('q') || new URLSearchParams(location.search).get('find') || '').trim().slice(0, 80); if (pq) opts.q = pq; }
    openPanel(id, opts);
    if (opts.crop && S.project) { var b = targetImage(); if (b) startCrop(b.id); }
  }

  fire('init');
  renderHead();
  renderRail();
  renderToolbar();
  renderFoot();
  E.sceneEl.style.setProperty('--sx-workspace', '');

  /* A vector shape handed over by a tool page (svg-shape-generator/, meta.kind 'svg'): sanitised, then added to the last
     design as an svg layer, or to a new square page when there is none. */
  function addHandoffSvg(meta) {
    var markup = LE.project && LE.project.sanitizeSvg ? LE.project.sanitizeSvg(String(meta.svg || '')) : '';
    if (!markup) { toast('That shape could not be added.'); return Promise.resolve(null); }
    var name = String(meta.name || 'Shape').slice(0, 60), last = null;
    try { last = localStorage.getItem('le-studio-last'); } catch (e) {}
    var opened = last ? openProject(last).catch(function () { return null; }) : Promise.resolve(null);
    return opened.then(function () {
      if (!S.project) newDesign(1080, 1080, name);
      var d = doc(), a = +meta.w > 0 && +meta.h > 0 ? meta.w / meta.h : 1, side = Math.min(d.width, d.height) * 0.6;
      var w = Math.round(a >= 1 ? side : side * a), hh = Math.round(a >= 1 ? side / a : side);
      var id = scene.add({ type: 'svg', name: name, svg: markup, x: Math.round((d.width - w) / 2), y: Math.round((d.height - hh) / 2), w: w, h: hh });
      scene.select([id]);
      toast(name + ' added as a vector layer');
      return 'ok';
    });
  }
  /* A gradient handed over by a tool page (gradient-maker/, meta.kind 'gradient'): checked by LE.Scene.richOf (the full check
     once le-gradients.js is here), then a NEW design of w x h with it as the page background, set the way the Gradient
     editor sets it (bgOf in le-studio-gradients.js). The last design is left alone. Resolves null when the record is not usable. */
  function addHandoffGradient(meta) {
    var full = LE.gradBoot && !LE.grad ? LE.gradBoot.load(null).catch(function () {}) : Promise.resolve();
    return full.then(function () {
      var s = meta.spec && typeof meta.spec === 'object' && LE.Scene.richOf ? LE.Scene.richOf(meta.spec) : null;
      if (!s || !Array.isArray(s.colors) || s.colors.length < 2) return null;
      var side = function (v) { v = Math.round(Number(v)); return v >= 16 && v <= 8000 ? v : 1080; };
      var w = side(meta.w), hh = side(meta.h);
      cancelPreview();
      var page = LE.project.blankPage(w, hh, { type: 'gradient', kind: 'linear', colors: s.colors.slice(0, 8), angle: Math.round(s.angle) || 0, color: s.colors[0], spec: s });
      var name = (typeof meta.name === 'string' ? meta.name : '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 80) || 'Gradient';
      setProject(LE.project.create({ name: name, pages: [page], studio: { originalSize: { w: w, h: hh }, fit: 'cover', focal: { x: 0.5, y: 0.5 }, scaleContent: true } }));
      loadPage(0);
      saveNow({ created: true });
      return 'ok';
    });
  }
  /* How the page was opened decides whether the last design comes back (docs/HANDOFF.md "Fresh canvas"):
     - ?design=<id> opens that design;
     - a reload, Back/Forward, the installed app (?app=design alone), ?present= and agent links resume the last design;
     - a link that starts something (?tool=, ?make=, ?new=, ?preset=, ?mode=, a #d= template link…) or any link from
       another page of this site starts fresh;
     - otherwise (a bookmark, a typed address) the last design comes back as before. */
  var LAUNCH_KEYS = ['tool', 'make', 'new', 'preset', 'mix', 'start', 'cat', 'workflow', 'open', 'mode', 'size', 'q', 'template'];
  function launchKind() {
    var q, nav = null;
    try { q = new URLSearchParams(location.search); } catch (e) { return {}; }
    var id = (q.get('design') || '').replace(/[^\w-]/g, '').slice(0, 80);
    if (id) {
      try { var u = new URL(location.href); u.searchParams.delete('design'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
      return { design: id };
    }
    /* /studio/?q=… is the home's results page (le-studio-home.js): a reload or a shared link shows it again. */
    if (q.get('q') && !q.get('tool')) return { fresh: true };
    try { nav = performance.getEntriesByType('navigation')[0]; } catch (e) {}
    var type = nav && nav.type;
    if (type === 'reload' || type === 'back_forward') return {};
    if (q.has('present') || q.has('agent')) return {};
    if (/(?:^#|[#&])d=[A-Za-z0-9_-]/.test(location.hash || '')) return { fresh: true };
    if (LAUNCH_KEYS.some(function (k) { return q.has(k); })) return { fresh: true };
    var ref = null;
    try { ref = document.referrer ? new URL(document.referrer) : null; } catch (e) {}
    if (ref && ref.origin === location.origin && !/\/studio\/(?:index\.html)?$/.test(ref.pathname)) return { fresh: true };
    return {};
  }
  ctx.launchKind = launchKind;
  function boot() {
    var handoff = LE.handoff ? LE.handoff.take().catch(function () { return null; }) : Promise.resolve(null);
    return handoff.then(function (ho) {
      /* An unusable gradient record falls through to the normal start below. */
      if (ho && ho.meta && ho.meta.kind === 'gradient') return addHandoffGradient(ho.meta).then(function (r) { return r ? { done: r } : null; }, function () { return null; });
      return ho;
    }).then(function (ho) {
      if (ho && ho.done) return ho.done;
      if (ho && ho.meta && ho.meta.kind === 'svg') return addHandoffSvg(ho.meta);
      if (ho && ho.blob) {
        var name = (ho.meta && ho.meta.name) || 'photo.png', hoFile = new File([ho.blob], name, { type: ho.blob.type || 'image/png' }), hoLast = null;
        try { hoLast = localStorage.getItem('le-studio-last'); } catch (e) {}
        return newFromPhoto(hoFile).then(function () {
          /* From the Gallery, with a design left open earlier: it may have been meant for that one. */
          if (hoLast && ho.meta && ho.meta.from === 'gallery') {
            var made = S.project.id;
            toast('Opened as a new design.', { action: { label: 'Add to your last design', fn: function () {
              var untouched = S.project && S.project.id === made && !S.canUndo;
              openProject(hoLast).then(function () { if (untouched) LE.project.remove(made).catch(function () {}); return addFiles([hoFile]); }, function () {});
            } }, ms: 9000 });
          }
          /* A cut-out made on the background remover page: kept for le-studio-cutout.js, which checks it and puts it on this photo. */
          var hc = ho.meta && ho.meta.cutout;
          if (hc && typeof hc === 'object' && hc.mask instanceof Blob && S.baseId) {
            S.handoffCutout = { layerId: S.baseId, mask: hc.mask, model: hc.model, feather: hc.feather, backdrop: hc.backdrop };
            if (LE.modules && LE.modules.need) LE.modules.need('cutout').catch(function () {});
          }
          if (ho.meta && ho.meta.recipe) {
            var v = LE.recipes.validate(ho.meta.recipe);
            if (v.ok) { S.handoffRecipe = v.workflow; openPanel('recipes', { recipe: v.workflow.metadata.id }); return 'panel'; }
          }
          return 'ok';
        });
      }
      var last = null, how = launchKind();
      try { last = localStorage.getItem('le-studio-last'); } catch (e) {}
      if (how.design) {
        /* ?design=<id>: that design, whatever opened the page (a missing one leaves the start screen). */
        return openProject(how.design).then(function () { return 'ok'; }, function () { return null; });
      }
      if (!last) return null;
      if (coachStep() < 1) coachMark('off');
      if (how.fresh) {
        /* A link from a landing page (or a tool, a maker, a template link) starts fresh. The last design stays saved and one
           click away: the start screen leads with it, and the toast opens it. */
        S.freshLast = last;
        setTimeout(function () {
          if (S.project || S.freshLast !== last || overPage()) return;
          toast('Your last design is saved in Your designs.', { action: { label: 'Open it', fn: function () { openProject(last).catch(function () {}); } }, ms: 7000, passing: true });
        }, 600);
        return null;
      }
      return openProject(last, {
        toast: 'Restored your last design',
        action: { label: 'Start new', fn: function () { cmd('newDesign'); } }
      }).then(function () { return 'ok'; }, function () { return null; });
    }).then(function (r) {
      if (!S.project) showStart();
      if (r !== 'panel') applyToolParam();
      fire('ready', r);
    }).catch(function (err) {
      console.error(err);
      showStart();
    });
  }
  /* Template links (#d=…) open a preview sheet once the studio is ready; design files share the project picker. */
  if (E.fileProject && LE.design) E.fileProject.accept = LE.files.accept(['pack', 'design']);
  boot().then(function () { if (LE.design && LE.design.studioBoot) LE.design.studioBoot(ctx); });

  /* Install hooks (le-pwa.js): files opened from the system or shared to the app, saving before an update,
     and the memory guard that lets big bitmaps go while the tab is in the background. */
  function pwaHooks(P) {
    if (!P || !P.registerEditor) return;
    P.onLaunchFiles(function (files) {
      var recipe = files.filter(function (f) { return isKind(f, 'recipe'); })[0];
      var rest = files.filter(function (f) { return f !== recipe; });
      if (rest.length) addFiles(rest);
      if (recipe) { openPanel('recipes'); if (S.onRecipeFile) S.onRecipeFile(recipe); }
    });
    P.registerEditor({
      name: 'Design Studio',
      isBusy: function () { return !!S.project; },
      save: function () { return S.dirty ? saveNow() : null; },
      discard: function () { clearTimeout(S.saveTimer); S.dirty = false; try { localStorage.removeItem('le-studio-last'); } catch (e) {} },
      release: function () { if (scene._clearBitmaps) scene._clearBitmaps(); releasePhotos(); },
      restore: function () { if (scene._mark) scene._mark(); },
      stats: function () {
        var n = 0, px = 0;
        Object.keys(S.mem).forEach(function (k) { var c = S.mem[k] && S.mem[k].canvas; if (c) { n++; px += c.width * c.height; } });
        return { photos: n, bytes: px * 4, text: n ? n + ' photo' + (n > 1 ? 's' : '') + ' open, about ' + Math.round(px * 4 / 1048576) + ' MB of image memory' : 'No photos open' };
      }
    });
  }
  if (window.LEPwa) pwaHooks(window.LEPwa); else window.addEventListener('le-pwa-ready', function () { pwaHooks(window.LEPwa); }, { once: true });
  var checks = LE.recipes && LE.recipes.selfCheck ? LE.recipes.selfCheck() : [];
  checks.forEach(function (c) { if (!c.ok) console.warn(c.name, c.errors); });
})();
