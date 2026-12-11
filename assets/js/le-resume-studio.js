/* JustEdit CV and résumé, part 4 of 4: the "CV and résumé" area of the PDF Studio (docs/RESUME.md).
   A panel (PS.panels.resume): start, pick a design, import, saved résumés. A full-height workbench with two ways to
   edit: Step by step (one topic per screen, big fields, progress) and On the page (click any part of the live page and
   edit it where it is). A rich-text editor for bullets (bold, italic, lists; pasted text arrives as plain text), photos,
   the ATS check with a job-description keyword match and a read-back of the PDF's own text, and downloads: PDF, ATS copy,
   LaTeX, plain text, JSON Resume. Everything stays on the device (localStorage "le-resume-v1").
   Needs le-resume-core.js and le-resume-render.js (loaded first by the PDF Studio's loader map). ES2018. */
(function (global) {
  'use strict';

  var LE = global.LE || {}, PS = global.PS, RS = LE.resume, R = LE.resumeRender, d = global.document;
  if (!PS || !PS.panels || !RS || !R || !d) return;

  /* ---------- small DOM helpers ---------- */
  var ICONS = {
    back: '<path d="m15 6-6 6 6 6"/>', next: '<path d="m9 6 6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>', check: '<path d="m5 12 4 4 10-10"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', shield: '<path d="M12 3 4 6v6c0 4.4 3.4 8.3 8 9 4.6-.7 8-4.6 8-9V6z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    italic: '<path d="M10 5h8M6 19h8M14 5l-4 14"/>', list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>', steps: '<path d="M4 6h16M4 12h10M4 18h6"/>', sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4"/>'
  };
  function ic(n) { return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || ICONS.file) + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function h(tag, cls, html, attrs) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); }); return n; }
  function btn(cls, html, fn, attrs) { var b = h('button', cls, html, Object.assign({ type: 'button' }, attrs || {})); if (fn) b.addEventListener('click', fn); return b; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  var fid = 0;
  function nid(p) { return (p || 'rsm') + '-' + (++fid); }
  function root() { return d.documentElement.getAttribute('data-root') || '../'; }
  function saveBlob(blob, name) {
    if (global.IT && IT.download) { IT.download(blob, name); return; }
    var a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  /* ---------- state ---------- */
  var W = null, st = null;
  var STEPS = [
    { id: 'design', title: 'Design', hint: 'Pick a look. You can change it at any time; your words stay.' },
    { id: 'you', title: 'About you', hint: 'Your name and how to reach you go at the top of every design.' },
    { id: 'summary', title: 'Summary', hint: 'Two or three lines: who you are, your strongest results, what you want next.' },
    { id: 'experience', title: 'Experience', hint: 'Most recent first. Start each bullet with an action and end with a result.' },
    { id: 'education', title: 'Education', hint: 'Degrees, schools and courses, most recent first.' },
    { id: 'skills', title: 'Skills', hint: 'Use the words job adverts use. Group them so they are quick to scan.' },
    { id: 'more', title: 'More sections', hint: 'Projects, certificates, languages and more. Rename, hide or reorder any section.' },
    { id: 'finish', title: 'Check and download', hint: 'Fix what the check finds, match a job advert, then download.' }
  ];
  var GROUP_NOTE = { 'With images': ' · textures and photos behind the text', Creative: ' · colour, side columns, photos', Standard: ' · one column, safest for tracking systems' };
  var DEFAULT_ACCENTS = ['#1F3A5F', '#0F5F63', '#7A2E2E', '#3E5BD8', '#5B3FD9', '#B4532A', '#167A5B', '#C2412D', '#111111', '#9E2B25'];

  /* ---------- the panel ---------- */
  PS.panels.resume = {
    title: 'CV and résumé', icon: 'file', tone: 'violet', snap: 'full', noDoc: true,
    build: function (pane) { renderPanel(pane); },
    show: function (pane) { renderPanel(pane); }
  };
  function previewSrc(id) { return root() + 'assets/data/resume/previews/' + id + '.webp'; }
  function renderPanel(pane) {
    pane.innerHTML = '';
    pane.appendChild(h('p', 'ps-note ps-lead', 'A résumé or CV in ' + R.DESIGNS.length + ' designs, standard and creative, built for applicant tracking systems: real text, standard headings, saved as PDF or LaTeX.'));
    var start = h('div', 'rsm-start');
    start.appendChild(btn('btn btn-primary rsm-start-main', ic('steps') + '<span>Start step by step</span>', function () { openNew({ mode: 'steps' }); }, { 'data-act': 'resume-new' }));
    start.appendChild(btn('btn rsm-start-alt', ic('pen') + '<span>Edit on the page</span>', function () { openNew({ mode: 'page' }); }, { 'data-act': 'resume-new-page' }));
    pane.appendChild(start);
    /* every design, by group: a tap starts a résumé in it */
    R.GROUPS.forEach(function (grp) {
      var list = R.DESIGNS.filter(function (x) { return x.group === grp; });
      if (!list.length) return;
      pane.appendChild(h('h4', 'rsm-panel-h', esc(grp) + ' <span class="rsm-panel-n">' + list.length + '</span>'));
      var g = h('div', 'rsm-mini', null, { 'data-group': grp });
      list.forEach(function (des) {
        g.appendChild(btn('rsm-mini-card', '<span class="rsm-mini-img"><img src="' + esc(previewSrc(des.id)) + '" alt="" loading="lazy" width="120" height="170"></span><span>' + esc(des.name) + '</span>', function () { openNew({ mode: 'steps', design: des.id, step: 1 }); }, { 'data-design': des.id, 'aria-label': 'Start with the ' + des.name + ' design', title: des.blurb }));
      });
      pane.appendChild(g);
    });
    pane.appendChild(btn('pd-entry rsm-import-row', ic('upload') + '<span><strong>Import</strong> · a JSON Resume file (.json) or a résumé you saved here</span>', importJson, { 'data-act': 'resume-import' }));
    var drafts = RS.store.drafts();
    if (drafts.length) {
      pane.appendChild(h('h4', 'rsm-panel-h', 'Saved on this device'));
      var ul = h('ul', 'rsm-drafts');
      drafts.forEach(function (doc) {
        var li = h('li', 'rsm-draft');
        var when = new Date(doc.updated);
        li.appendChild(btn('rsm-draft-open', '<strong>' + esc(doc.basics.name || 'Untitled résumé') + '</strong><small>' + esc((doc.basics.title || R.design(doc.design).name) + ' · ' + when.toLocaleDateString()) + '</small>', function () { openEditor(doc, { mode: 'steps' }); }, { 'data-draft': doc.id }));
        li.appendChild(btn('ps-ib rsm-draft-x', ic('trash'), function () {
          if (!global.confirm('Delete this résumé from this device? This cannot be undone.')) return;
          RS.store.remove(doc.id); renderPanel(pane);
        }, { 'aria-label': 'Delete ' + (doc.basics.name || 'résumé'), title: 'Delete' }));
        ul.appendChild(li);
      });
      pane.appendChild(ul);
    }
    pane.appendChild(h('p', 'rsm-private', ic('shield') + '<span>Made on this device. Nothing is uploaded, and no account is needed.</span>'));
  }
  function refreshPanel() { var p = $('.ps-pane[data-pane="resume"]'); if (p) renderPanel(p); }
  function importJson() {
    var inp = h('input', null, null, { type: 'file', accept: '.json,application/json' });
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      if (f.size > 2e6) { say('That file is too large for a résumé (over 2 MB).', 4000); return; }
      f.text().then(function (t) {
        var j = JSON.parse(t), doc;
        if (j && j.kind === 'resume' && j.basics && Array.isArray(j.sections)) doc = RS.sanitize(j);
        else doc = RS.fromJsonResume(j);
        doc.id = RS.uid('cv'); doc.sampleMark = false;
        openEditor(doc, { mode: 'steps', step: 1 });
        say('Imported. Check each step, then pick a design.', 4000);
      }).catch(function () { say('That file is not a résumé this can read (JSON Resume or a JustEdit résumé).', 5000); });
    });
    inp.click();
  }

  /* ---------- workbench ---------- */
  function workbench() {
    if (W) return W;
    W = h('section', 'rsm-work', '', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rsm-title', hidden: true });
    W.innerHTML =
      '<header class="rsm-head">' +
        '<button class="ps-ib rsm-close" type="button" aria-label="Back to the PDF Studio" title="Back">' + ic('back') + '</button>' +
        '<div class="rsm-head-text"><h2 id="rsm-title">CV and résumé</h2><p class="rsm-head-sub">' + ic('shield') + '<span class="rsm-save-state">Made on this device. Nothing is uploaded.</span></p></div>' +
        '<div class="rsm-modes" role="tablist" aria-label="How to edit">' +
          '<button type="button" role="tab" data-mode="steps" aria-selected="true">' + ic('steps') + '<span>Step by step</span></button>' +
          '<button type="button" role="tab" data-mode="page" aria-selected="false">' + ic('pen') + '<span>On the page</span></button>' +
        '</div>' +
        '<div class="rsm-head-acts">' +
          '<button class="ps-ib" type="button" data-act="resume-undo" aria-label="Undo" title="Undo (Ctrl+Z)">' + ic('undo') + '</button>' +
          '<button class="ps-ib" type="button" data-act="resume-redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">' + ic('redo') + '</button>' +
          '<button class="btn rsm-dl" type="button" data-act="resume-pdf">' + ic('download') + '<span>Download PDF</span></button>' +
        '</div>' +
      '</header>' +
      '<div class="rsm-tabs" role="tablist" aria-label="View"><button type="button" role="tab" data-view="edit" aria-selected="true">Edit</button><button type="button" role="tab" data-view="preview" aria-selected="false">Preview</button></div>' +
      '<div class="rsm-body" data-view="edit" data-mode="steps">' +
        '<div class="rsm-main"><nav class="rsm-progress" aria-label="Steps"></nav><div class="rsm-step" tabindex="-1"></div><div class="rsm-nav"></div></div>' +
        '<aside class="rsm-side" aria-label="Live preview">' +
          '<div class="rsm-pv-bar"><span class="rsm-pv-info" aria-live="polite"></span><span class="rsm-pv-tip">Click any part of the page to edit it.</span></div>' +
          '<div class="rsm-pages"></div>' +
        '</aside>' +
      '</div>';
    d.body.appendChild(W);
    $('.rsm-close', W).addEventListener('click', close);
    $$('.rsm-modes button', W).forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); }); });
    $$('.rsm-tabs button', W).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        $('.rsm-body', W).setAttribute('data-view', v);
        $$('.rsm-tabs button', W).forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
        if (v === 'preview') schedule(0);
      });
    });
    $('[data-act="resume-undo"]', W).addEventListener('click', undo);
    $('[data-act="resume-redo"]', W).addEventListener('click', redo);
    $('[data-act="resume-pdf"]', W).addEventListener('click', function (e) { downloadPdf(false, e.currentTarget); });
    $('.rsm-pages', W).addEventListener('click', onPreviewClick);
    d.addEventListener('keydown', function (e) {
      if (!W || W.hidden) return;
      if (e.key === 'Escape') { if (closePop()) { e.preventDefault(); return; } e.stopPropagation(); close(); return; }
      var mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z') && !isTyping(e.target)) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if (mod && e.key === 'y' && !isTyping(e.target)) { e.preventDefault(); redo(); }
    }, true);
    return W;
  }
  function isTyping(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function close() {
    if (!W) return;
    closePop();
    if (st) save(true);
    st = null;
    W.hidden = true;
    d.body.classList.remove('rsm-open');
    refreshPanel();
  }
  function setMode(m) {
    if (!st) return;
    st.mode = m === 'page' ? 'page' : 'steps';
    RS.store.prefs({ mode: st.mode });
    $('.rsm-body', W).setAttribute('data-mode', st.mode);
    $$('.rsm-modes button', W).forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-mode') === st.mode)); });
    closePop();
    if (st.mode === 'page') { $('.rsm-body', W).setAttribute('data-view', 'preview'); renderPageSide(); }
    else { $('.rsm-body', W).setAttribute('data-view', 'edit'); renderStep(); }
    schedule(0);
  }

  /* opts: { mode, design, step } */
  function openNew(opts) {
    opts = opts || {};
    var doc = RS.sample();
    if (opts.design) doc.design = R.design(opts.design).id;
    openEditor(doc, opts);
  }
  function openEditor(doc, opts) {
    opts = opts || {};
    workbench();
    st = { doc: RS.sanitize(doc), step: opts.step || 0, mode: opts.mode || RS.store.prefs().mode || 'steps', timer: 0, seq: 0, hist: [], fut: [], histT: 0, saveT: 0, pop: null, ats: null, lastHist: '' };
    st.lastHist = JSON.stringify(st.doc);
    W.hidden = false;
    d.body.classList.add('rsm-open');
    setMode(st.mode);
    if (PS.resume) PS.resume.st = st;
  }

  /* ---------- changes, history, saving ---------- */
  function changed(opts) {
    opts = opts || {};
    if (!st) return;
    if (st.doc.sampleMark && opts.own !== false) { st.doc.sampleMark = false; var b = $('.rsm-sample', W); if (b) b.remove(); }
    clearTimeout(st.histT);
    st.histT = setTimeout(pushHist, 500);
    clearTimeout(st.saveT);
    st.saveT = setTimeout(function () { save(true); }, 1500);
    $('.rsm-save-state', W).textContent = 'Saving on this device…';
    schedule(opts.now ? 0 : 180);
    if (opts.rerender) renderStep();
  }
  function pushHist() {
    if (!st) return;
    var s = JSON.stringify(st.doc);
    if (s === st.lastHist) return;
    st.hist.push(st.lastHist); if (st.hist.length > 60) st.hist.shift();
    st.fut = []; st.lastHist = s;
  }
  function undo() { if (!st) return; pushHist(); if (!st.hist.length) { say('Nothing to undo.', 1500); return; } st.fut.push(st.lastHist); st.lastHist = st.hist.pop(); st.doc = RS.sanitize(JSON.parse(st.lastHist)); afterHist(); }
  function redo() { if (!st || !st.fut.length) { say('Nothing to redo.', 1500); return; } st.hist.push(st.lastHist); st.lastHist = st.fut.pop(); st.doc = RS.sanitize(JSON.parse(st.lastHist)); afterHist(); }
  function afterHist() { closePop(); if (st.mode === 'steps') renderStep(); else renderPageSide(); schedule(0); save(true); }
  function save(quiet) {
    if (!st) return;
    var r = RS.store.save(st.doc);
    var el = W && $('.rsm-save-state', W);
    if (r === false) { if (el) el.textContent = 'Not saved: this browser’s storage is full.'; if (!quiet) say('This browser’s storage is full. Delete old résumés, then try again.', 5000); return; }
    if (r === 'no-photo') { if (el) el.textContent = 'Saved without the photo (storage is full).'; return; }
    if (el) el.textContent = 'Saved on this device. Nothing is uploaded.';
  }

  /* ---------- preview ---------- */
  function schedule(ms) {
    if (!st) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(renderPreview, ms == null ? 180 : ms);
  }
  function renderPreview() {
    if (!st || !W || W.hidden) return;
    var seq = ++st.seq, doc = RS.clone(st.doc), box = $('.rsm-pages', W);
    if (!box.firstChild) box.innerHTML = '<div class="rsm-pv-wait" role="status" aria-busy="true"><span class="skel"></span></div>';
    R.layout(doc).then(function (res) {
      return R.webFonts(res).then(function () { return res; });
    }).then(function (res) {
      if (!st || seq !== st.seq) return;
      st.res = res;
      var scroll = box.scrollTop;
      /* redraw the pages, keep an open popover editor where it is */
      [].slice.call(box.children).forEach(function (n) { if (!n.classList.contains('rsm-pop')) n.remove(); });
      var popEl = $('.rsm-pop', box);
      res.pages.forEach(function (pg, i) {
        var fig = h('figure', 'rsm-page', R.toSVG(pg, { hits: true, label: 'Résumé page ' + (i + 1) + ' of ' + res.pages.length }), { 'data-page': i });
        box.insertBefore(fig, popEl);
      });
      box.scrollTop = scroll;
      var des = R.design(doc.design);
      $('.rsm-pv-info', W).textContent = des.name + ' · ' + res.pages.length + (res.pages.length === 1 ? ' page' : ' pages') + ' · ' + (res.ats === 'best' ? 'one column' : 'two columns, ATS copy available');
      if (res.warnings.length) $('.rsm-pv-info', W).textContent += ' · ' + res.warnings[0].text;
      if (st.pop) markHit(st.pop.ref);
      if (st.mode === 'steps' && STEPS[st.step] && STEPS[st.step].id === 'finish') refreshCheck();
    }).catch(function (e) {
      if (!st || seq !== st.seq) return;
      box.innerHTML = '<p class="ps-note" role="alert">The preview could not be drawn: ' + esc(e && e.message ? e.message : e) + '</p>';
    });
  }
  function hitAt(ev) {
    var r = ev.target && ev.target.closest && ev.target.closest('.rsm-hit');
    return r ? r.getAttribute('data-ref') : null;
  }
  function onPreviewClick(ev) {
    if (!st) return;
    if (ev.target && ev.target.closest && ev.target.closest('.rsm-pop')) return;
    var ref = hitAt(ev);
    if (!ref) { closePop(); return; }
    if (st.mode === 'page') openPop(ref, ev.target.closest('.rsm-hit'));
    else jumpTo(ref);
  }
  function markHit(ref) {
    $$('.rsm-hit.is-on', W).forEach(function (n) { n.classList.remove('is-on'); });
    $$('.rsm-hit', W).forEach(function (n) { if (n.getAttribute('data-ref') === ref) n.classList.add('is-on'); });
  }
  /* Step-by-step: a click on the page goes to its step and field */
  function jumpTo(ref) {
    var p = ref.split(':'), step = 1, focus = null;
    if (/^basics\./.test(ref)) { step = 1; focus = ref === 'basics.title' ? 'title' : ref === 'basics.contact' ? 'email' : 'name'; }
    else if (/^summary/.test(ref)) step = 2;
    else {
      var sec = st.doc.sections.filter(function (s) { return s.id === p[1]; })[0];
      if (sec) {
        var first = firstOf(sec.type);
        step = sec.type === 'experience' && first === sec ? 3 : sec.type === 'education' && first === sec ? 4 : sec.type === 'skills' && first === sec ? 5 : 6;
        if (p[0] === 'item') st.openItem = p[2];
      }
    }
    goStep(step);
    if (st.openItem) { var it = $('[data-item="' + st.openItem + '"]', W); if (it) { it.open = true; it.scrollIntoView({ block: 'center', behavior: 'smooth' }); var f = $('input,[contenteditable]', it); if (f) f.focus({ preventScroll: true }); } st.openItem = null; }
    else if (focus) { var fi = $('[data-f="' + focus + '"]', W); if (fi) fi.focus(); }
    markHit(ref);
  }

  /* ---------- On the page: a popover editor where you clicked ---------- */
  function closePop() {
    if (!st || !st.pop) return false;
    st.pop.el.remove(); st.pop = null;
    $$('.rsm-hit.is-on', W).forEach(function (n) { n.classList.remove('is-on'); });
    return true;
  }
  function openPop(ref, hitEl) {
    closePop();
    var box = $('.rsm-pages', W), pop = h('div', 'rsm-pop', '', { role: 'dialog', 'aria-label': 'Edit this part' });
    var head = h('div', 'rsm-pop-head');
    head.appendChild(h('strong', null, esc(popTitle(ref))));
    head.appendChild(btn('ps-ib', ic('x'), closePop, { 'aria-label': 'Done editing', title: 'Done' }));
    pop.appendChild(head);
    var body = h('div', 'rsm-pop-body');
    fillEditorFor(ref, body);
    pop.appendChild(body);
    box.appendChild(pop);
    /* place it under the clicked part, inside the preview */
    var br = box.getBoundingClientRect(), hr = hitEl.getBoundingClientRect();
    var top = hr.bottom - br.top + box.scrollTop + 8, left = Math.max(8, Math.min(hr.left - br.left, br.width - Math.min(440, br.width - 16) - 8));
    pop.style.top = top + 'px'; pop.style.left = left + 'px';
    st.pop = { el: pop, ref: ref };
    markHit(ref);
    var f = $('input,textarea,[contenteditable="true"]', pop);
    if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 30);
    pop.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function popTitle(ref) {
    if (ref === 'basics.name') return 'Name';
    if (ref === 'basics.title') return 'Headline';
    if (ref === 'basics.contact') return 'Contact details';
    if (/^summary/.test(ref)) return 'Summary';
    var p = ref.split(':'), sec = secById(p[1]);
    if (!sec) return 'Edit';
    return p[0] === 'sec' ? 'Section: ' + sec.title : sec.title;
  }
  function secById(id) { return st.doc.sections.filter(function (s) { return s.id === id; })[0] || null; }
  function fillEditorFor(ref, host) {
    var B = st.doc.basics;
    if (ref === 'basics.name' || ref === 'basics.title') {
      host.appendChild(field('Full name', B.name, function (v) { B.name = v; changed(); }, { f: 'name', autocomplete: 'name' }));
      host.appendChild(field('Headline', B.title, function (v) { B.title = v; changed(); }, { f: 'title', placeholder: 'For example: Senior Product Designer' }));
      return;
    }
    if (ref === 'basics.contact') { contactFields(host); return; }
    if (/^summary/.test(ref)) {
      host.appendChild(field('Heading', st.doc.summaryTitle, function (v) { st.doc.summaryTitle = v || 'Summary'; changed(); }, { help: 'Standard: Summary or Profile.' }));
      host.appendChild(richField('Summary', st.doc.summary, function (v) { st.doc.summary = v; changed(); }, { rows: 4 }));
      return;
    }
    var p = ref.split(':'), sec = secById(p[1]);
    if (!sec) return;
    if (p[0] === 'sec') { sectionHeadFields(host, sec); return; }
    var it = sec.items.filter(function (x) { return x.id === p[2]; })[0];
    if (it) itemFields(host, sec, it);
  }
  /* the side column in On the page mode: design, colour and quick links */
  function renderPageSide() {
    var main = $('.rsm-main', W);
    $('.rsm-progress', W).innerHTML = '';
    $('.rsm-nav', W).innerHTML = '';
    var host = $('.rsm-step', W);
    host.innerHTML = '';
    host.appendChild(h('h3', 'rsm-step-title', 'Edit on the page'));
    host.appendChild(h('p', 'rsm-step-hint', 'Click any part of the page: your name, a job, a skill, a heading. It opens right there. Changes show at once.'));
    if (st.doc.sampleMark) host.appendChild(sampleBanner());
    designControls(host, true);
    var row = h('div', 'rsm-row-btns');
    row.appendChild(btn('btn', ic('plus') + '<span>Add a section</span>', function () { setMode('steps'); goStep(6); }));
    row.appendChild(btn('btn', ic('check') + '<span>Check and download</span>', function () { setMode('steps'); goStep(7); }));
    row.appendChild(btn('btn', ic('file') + '<span>Edit in the PDF Studio</span>', function (e) { openInStudio(e.currentTarget); }, { 'data-act': 'resume-studio-page' }));
    host.appendChild(row);
    main.scrollTop = 0;
  }

  /* ---------- Step by step ---------- */
  function goStep(i) { if (!st) return; st.step = Math.max(0, Math.min(STEPS.length - 1, i)); if (st.mode !== 'steps') setMode('steps'); else renderStep(); var s = $('.rsm-step', W); if (s) s.focus({ preventScroll: true }); $('.rsm-main', W).scrollTop = 0; }
  function renderStep() {
    if (!st || st.mode !== 'steps') return;
    var prog = $('.rsm-progress', W);
    prog.innerHTML = '';
    var ol = h('ol', 'rsm-dots');
    STEPS.forEach(function (s, i) {
      var li = h('li', i < st.step ? 'is-done' : i === st.step ? 'is-on' : '');
      li.appendChild(btn('rsm-dot', '<span class="rsm-dot-n">' + (i < st.step ? ic('check') : (i + 1)) + '</span><span class="rsm-dot-t">' + esc(s.title) + '</span>', function () { goStep(i); }, { 'aria-current': i === st.step ? 'step' : null, 'data-step': s.id }));
      ol.appendChild(li);
    });
    prog.appendChild(ol);
    prog.appendChild(h('div', 'rsm-bar', '<i style="width:' + Math.round(st.step / (STEPS.length - 1) * 100) + '%"></i>', { 'aria-hidden': 'true' }));
    var host = $('.rsm-step', W), S = STEPS[st.step];
    host.innerHTML = '';
    host.setAttribute('data-step', S.id);
    host.appendChild(h('p', 'rsm-step-kicker', 'Step ' + (st.step + 1) + ' of ' + STEPS.length));
    host.appendChild(h('h3', 'rsm-step-title', esc(S.title)));
    host.appendChild(h('p', 'rsm-step-hint', esc(S.hint)));
    if (st.doc.sampleMark && st.step <= 2) host.appendChild(sampleBanner());
    ({ design: stepDesign, you: stepYou, summary: stepSummary, experience: function (x) { stepSection(x, 'experience'); }, education: function (x) { stepSection(x, 'education'); },
      skills: function (x) { stepSection(x, 'skills'); }, more: stepMore, finish: stepFinish })[S.id](host);
    var nav = $('.rsm-nav', W);
    nav.innerHTML = '';
    if (st.step > 0) nav.appendChild(btn('btn btn-quiet rsm-prev', ic('back') + '<span>Back</span>', function () { goStep(st.step - 1); }));
    nav.appendChild(h('span', 'rsm-grow'));
    if (st.step < STEPS.length - 1) {
      if (st.step >= 1 && st.step < STEPS.length - 2) nav.appendChild(btn('btn btn-quiet', 'Skip to download', function () { goStep(STEPS.length - 1); }));
      nav.appendChild(btn('btn btn-primary rsm-next', '<span>Next: ' + esc(STEPS[st.step + 1].title) + '</span>' + ic('next'), function () { goStep(st.step + 1); }, { 'data-act': 'resume-next' }));
    }
  }
  function sampleBanner() {
    var b = h('div', 'rsm-sample', '<p>' + ic('info') + '<span>This is a <strong>sample</strong> so you can see each design filled in. Type over it, or start empty.</span></p>');
    b.appendChild(btn('btn btn-sm', 'Clear the sample', function () {
      var keep = { design: st.doc.design, accent: st.doc.accent, paper: st.doc.paper, id: st.doc.id };
      st.doc = Object.assign(RS.blank(), keep);
      changed({ rerender: true, now: true });
      if (st.mode === 'page') renderPageSide();
    }, { 'data-act': 'resume-clear-sample' }));
    return b;
  }

  /* ---------- fields ---------- */
  function field(label, value, onInput, o) {
    o = o || {};
    var id = nid('rf'), wrap = h('div', 'rsm-field' + (o.half ? ' is-half' : ''));
    wrap.appendChild(h('label', null, esc(label) + (o.optional ? ' <span class="rsm-opt">optional</span>' : ''), { for: id }));
    var inp = o.long ? h('textarea', 'input rsm-input', null, { id: id, rows: o.rows || 3 }) : h('input', 'input rsm-input', null, { id: id, type: o.type || 'text', autocomplete: o.autocomplete || 'off', inputmode: o.inputmode || null });
    inp.value = value || '';
    if (o.placeholder) inp.placeholder = o.placeholder;
    if (o.f) inp.setAttribute('data-f', o.f);
    if (o.max) inp.maxLength = o.max;
    inp.addEventListener('input', function () { onInput(inp.value, inp); });
    wrap.appendChild(inp);
    if (o.help) wrap.appendChild(h('p', 'rsm-help', esc(o.help)));
    return wrap;
  }
  function choice(label, value, options, onPick, o) {
    o = o || {};
    var wrap = h('div', 'rsm-field' + (o.half ? ' is-half' : '')), lid = nid('rc');
    wrap.appendChild(h('span', 'rsm-label', esc(label), { id: lid }));
    var g = h('div', 'rsm-chips', null, { role: 'radiogroup', 'aria-labelledby': lid });
    options.forEach(function (op) {
      var b = btn('rsm-chip', (op.icon ? op.icon : '') + '<span>' + esc(op.label) + '</span>', function () {
        $$('.rsm-chip', g).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
        onPick(op.v);
      }, { role: 'radio', 'aria-checked': String(op.v === value), tabindex: op.v === value ? 0 : -1, 'data-v': String(op.v) });
      if (op.style) b.setAttribute('style', op.style);
      g.appendChild(b);
    });
    g.addEventListener('keydown', function (e) {
      if (!/^Arrow/.test(e.key)) return;
      var bs = $$('.rsm-chip', g), i = bs.indexOf(d.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = bs[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length];
      n.focus(); n.click();
    });
    wrap.appendChild(g);
    if (o.help) wrap.appendChild(h('p', 'rsm-help', esc(o.help)));
    return wrap;
  }
  function check(label, value, onChange) {
    var id = nid('rk'), l = h('label', 'check rsm-check', null, { for: id });
    var i = h('input', null, null, { type: 'checkbox', id: id });
    i.checked = !!value;
    i.addEventListener('change', function () { onChange(i.checked); });
    l.appendChild(i); l.appendChild(d.createTextNode(' ' + label));
    return l;
  }
  function monthField(label, value, onInput, o) {
    o = o || {};
    var id = nid('rm'), wrap = h('div', 'rsm-field is-half');
    wrap.appendChild(h('label', null, esc(label), { for: id }));
    var inp = h('input', 'input rsm-input', null, { id: id, type: 'month', placeholder: 'YYYY-MM' });
    inp.value = /^\d{4}-\d{2}$/.test(value || '') ? value : '';
    if (value && !inp.value) { inp.type = 'text'; inp.value = value; }
    inp.addEventListener('input', function () { onInput(inp.value); });
    inp.addEventListener('change', function () { onInput(inp.value); });
    if (o.disabled) inp.disabled = true;
    wrap.appendChild(inp);
    return wrap;
  }

  /* ---------- the rich-text editor ---------- */
  function fillRich(area, value) {
    area.textContent = '';
    var ul = null;
    RS.parse(value).forEach(function (b) {
      var el;
      if (b.li) { if (!ul) { ul = d.createElement('ul'); area.appendChild(ul); } el = d.createElement('li'); ul.appendChild(el); }
      else { ul = null; el = d.createElement('div'); area.appendChild(el); }
      b.runs.forEach(function (r) {
        var n = d.createTextNode(r.t), w = n;
        if (r.i) { var e = d.createElement('i'); e.appendChild(w); w = e; }
        if (r.b) { var s = d.createElement('b'); s.appendChild(w); w = s; }
        el.appendChild(w);
      });
    });
    if (!area.firstChild) area.appendChild(d.createElement('div')).appendChild(d.createElement('br'));
  }
  function toMarkup(rootEl) {
    var lines = [], cur = null;
    var nl = function (li) { cur = { li: li, s: '' }; lines.push(cur); };
    var put = function (t, b, i) {
      t = t.replace(/ /g, ' ').replace(/[\r\n]+/g, ' ');
      if (!t) return;
      if (!cur) nl(false);
      var lead = (/^\s*/.exec(t) || [''])[0], trail = (/\s*$/.exec(t) || [''])[0], core = t.trim().replace(/([*_\\])/g, '\\$1');
      if (!core) { cur.s += t; return; }
      if (i) core = '*' + core + '*';
      if (b) core = '**' + core + '**';
      cur.s += lead + core + trail;
    };
    var walk = function (n, b, i, li) {
      if (n.nodeType === 3) { put(n.nodeValue, b, i); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName, sty = n.style || {};
      if (tag === 'BR') { if (cur) cur = null; else nl(li); return; }
      var nb = b || tag === 'B' || tag === 'STRONG' || parseInt(sty.fontWeight, 10) >= 600 || sty.fontWeight === 'bold';
      var ni = i || tag === 'I' || tag === 'EM' || sty.fontStyle === 'italic';
      var isList = tag === 'UL' || tag === 'OL', block = /^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(tag);
      if (tag === 'LI') nl(true);
      else if (block) nl(li);
      for (var c = n.firstChild; c; c = c.nextSibling) walk(c, nb, ni, li || tag === 'LI' || isList);
      if (block || isList) cur = null;
    };
    for (var c = rootEl.firstChild; c; c = c.nextSibling) walk(c, false, false, false);
    return lines.map(function (l) { return { li: l.li, s: l.s.replace(/\*\*\*\*/g, '').replace(/\s+$/, '') }; })
      .filter(function (l) { return l.s.trim(); }).map(function (l) { return (l.li ? '- ' : '') + l.s.replace(/^\s+/, ''); }).join('\n');
  }
  function richField(label, value, onInput, o) {
    o = o || {};
    var id = nid('rr'), wrap = h('div', 'rsm-field rsm-rich');
    wrap.appendChild(h('span', 'rsm-label', esc(label), { id: id + '-l' }));
    var bar = h('div', 'rsm-rich-bar', null, { role: 'toolbar', 'aria-label': label + ' formatting', 'aria-controls': id });
    var area = h('div', 'rsm-rich-area', null, { id: id, contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': id + '-l', spellcheck: 'true', 'data-placeholder': o.placeholder || '' });
    area.style.minHeight = ((o.rows || 4) * 1.6) + 'em';
    fillRich(area, value);
    var emit = function () { onInput(toMarkup(area)); };
    var cmd = function (c) { area.focus(); try { d.execCommand(c, false, null); } catch (e) {} emit(); };
    bar.appendChild(btn('rsm-rb', ic('bold'), function () { cmd('bold'); }, { 'aria-label': 'Bold', title: 'Bold (Ctrl+B)' }));
    bar.appendChild(btn('rsm-rb', ic('italic'), function () { cmd('italic'); }, { 'aria-label': 'Italic', title: 'Italic (Ctrl+I)' }));
    bar.appendChild(btn('rsm-rb', ic('list'), function () { cmd('insertUnorderedList'); }, { 'aria-label': 'Bullet list', title: 'Bullet list' }));
    if (o.tip) bar.appendChild(h('span', 'rsm-rich-tip', esc(o.tip)));
    area.addEventListener('input', emit);
    /* pasted text arrives as plain text: no styles, links or scripts come in with it */
    area.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain');
      if (t == null) return;
      e.preventDefault();
      t = t.replace(/\r\n?/g, '\n').replace(/^[ \t]*[•●▪–*-][ \t]+/gm, '- ');
      try { d.execCommand('insertText', false, t); } catch (err) {}
      setTimeout(function () { if (/(^|\n)- /.test(t)) fillRich(area, toMarkup(area).split('\n').map(function (l) { return l.replace(/^(\\-|-) /, '- '); }).join('\n')); emit(); }, 0);
    });
    area.addEventListener('drop', function (e) { e.preventDefault(); });
    wrap.appendChild(bar);
    wrap.appendChild(area);
    if (o.help) wrap.appendChild(h('p', 'rsm-help', esc(o.help)));
    if (o.starters && o.starters.length) {
      var sw = h('div', 'rsm-starters', '<span class="rsm-label">Ideas to start a bullet</span>');
      o.starters.forEach(function (s) {
        sw.appendChild(btn('rsm-starter', esc(s), function () {
          var cur = toMarkup(area);
          var next = (cur ? cur + '\n' : '') + '- ' + s + ' ';
          fillRich(area, next); onInput(next); area.focus();
          var r = d.createRange(); r.selectNodeContents(area); r.collapse(false); var sel = global.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        }));
      });
      wrap.appendChild(sw);
    }
    return wrap;
  }

  /* ---------- step: design ---------- */
  function designControls(host, compact) {
    var doc = st.doc;
    if (!compact) {
      var filt = st.filter || 'all';
      var f = choice('Show', filt, [{ v: 'all', label: 'All ' + R.DESIGNS.length }, { v: 'With images', label: 'With images ' + R.DESIGNS.filter(function (x) { return x.group === 'With images'; }).length }, { v: 'Creative', label: 'Creative ' + R.DESIGNS.filter(function (x) { return x.group === 'Creative'; }).length }, { v: 'Standard', label: 'Standard ' + R.DESIGNS.filter(function (x) { return x.group === 'Standard'; }).length }, { v: 'photo', label: 'With a photo' }, { v: 'one', label: 'One column' }], function (v) { st.filter = v; drawGallery(); });
      f.classList.add('rsm-filter');
      host.appendChild(f);
      var gal = h('div', 'rsm-gallery', null, { role: 'radiogroup', 'aria-label': 'Designs' });
      host.appendChild(gal);
      var drawGallery = function () {
        gal.innerHTML = '';
        var v = st.filter || 'all';
        var list = R.DESIGNS.filter(function (x) {
          return v === 'all' || x.group === v || (v === 'photo' && x.photo) || (v === 'one' && x.layout === 'single');
        });
        /* creative first, each group under its own heading, so both are seen without scrolling far */
        var order = R.GROUPS, lastGroup = null;
        list.sort(function (a, b) { return order.indexOf(a.group) - order.indexOf(b.group); });
        list.forEach(function (x) {
          if (x.group !== lastGroup) {
            lastGroup = x.group;
            var n = list.filter(function (y) { return y.group === x.group; }).length;
            gal.appendChild(h('h4', 'rsm-gal-h', esc(x.group) + ' <small>' + n + (GROUP_NOTE[x.group] || '') + '</small>', { role: 'presentation' }));
          }
          var on = x.id === doc.design;
          var b = btn('rsm-card' + (on ? ' is-on' : ''), '<span class="rsm-card-img"><img src="' + esc(previewSrc(x.id)) + '" alt="" loading="lazy" width="240" height="340"></span>' +
            '<span class="rsm-card-t"><strong>' + esc(x.name) + '</strong><small>' + esc(x.blurb) + '</small></span>' +
            '<span class="rsm-card-tags"><span class="rsm-tag">' + esc(x.group) + '</span>' + (x.layout === 'single' ? '<span class="rsm-tag is-ok">ATS: best</span>' : '<span class="rsm-tag">ATS copy</span>') + (x.photo ? '<span class="rsm-tag">Photo</span>' : '') + '</span>',
            function () {
              doc.design = x.id;
              $$('.rsm-card', gal).forEach(function (c) { c.classList.toggle('is-on', c === b); c.setAttribute('aria-checked', String(c === b)); });
              changed({ own: false, now: true });
            }, { role: 'radio', 'aria-checked': String(on), 'data-design': x.id });
          gal.appendChild(b);
        });
      };
      drawGallery();
    } else {
      var sel = h('select', 'input rsm-input', null, { id: nid('rd'), 'aria-label': 'Design' });
      ['Standard', 'Creative'].forEach(function (g) {
        var og = h('optgroup', null, null, { label: g });
        R.DESIGNS.filter(function (x) { return x.group === g; }).forEach(function (x) { og.appendChild(h('option', null, esc(x.name + ' · ' + x.blurb), { value: x.id })); });
        sel.appendChild(og);
      });
      sel.value = doc.design;
      sel.addEventListener('change', function () { doc.design = sel.value; changed({ own: false, now: true }); });
      var fw = h('div', 'rsm-field'); fw.appendChild(h('label', null, 'Design', { for: sel.id })); fw.appendChild(sel); host.appendChild(fw);
    }
    var des = R.design(doc.design);
    var cols = [{ v: '', label: 'Design’s own', style: '--sw:' + des.c.accent }].concat(DEFAULT_ACCENTS.filter(function (c) { return c !== des.c.accent; }).slice(0, 8).map(function (c) { return { v: c, label: c, style: '--sw:' + c }; }));
    var colour = choice('Accent colour', doc.accent || '', cols, function (v) { doc.accent = v; changed({ own: false, now: true }); });
    colour.classList.add('rsm-swatches');
    var pick = h('input', 'rsm-color', null, { type: 'color', 'aria-label': 'Any colour', title: 'Any colour' });
    pick.value = doc.accent || des.c.accent;
    pick.addEventListener('input', function () { doc.accent = pick.value.toUpperCase(); changed({ own: false }); });
    $('.rsm-chips', colour).appendChild(pick);
    host.appendChild(colour);
    var row = h('div', 'rsm-grid2');
    row.appendChild(choice('Paper', doc.paper, [{ v: 'A4', label: 'A4' }, { v: 'Letter', label: 'US Letter' }], function (v) { doc.paper = v; changed({ own: false, now: true }); }, { half: true }));
    row.appendChild(choice('Length', doc.fit, [{ v: 'auto', label: 'Natural' }, { v: 'one', label: 'Fit one page' }], function (v) { doc.fit = v; changed({ own: false, now: true }); }, { half: true }));
    host.appendChild(row);
  }
  function stepDesign(host) { designControls(host, false); }

  /* ---------- step: about you ---------- */
  function contactFields(host) {
    var B = st.doc.basics;
    var g = h('div', 'rsm-grid2');
    g.appendChild(field('Email', B.email, function (v) { B.email = v.trim() === v ? v : v; changed(); }, { f: 'email', type: 'email', autocomplete: 'email', half: true, inputmode: 'email' }));
    g.appendChild(field('Phone', B.phone, function (v) { B.phone = v; changed(); }, { f: 'phone', type: 'tel', autocomplete: 'tel', half: true }));
    host.appendChild(g);
    host.appendChild(field('City and country', B.location, function (v) { B.location = v; changed(); }, { f: 'location', autocomplete: 'address-level2', placeholder: 'For example: Pune, India', help: 'A full street address is not needed.' }));
    var links = h('div', 'rsm-links');
    links.appendChild(h('span', 'rsm-label', 'Links'));
    var list = h('div', 'rsm-link-list');
    var draw = function () {
      list.innerHTML = '';
      B.links.forEach(function (l, i) {
        var row = h('div', 'rsm-link-row');
        var a = h('input', 'input rsm-input rsm-link-label', null, { 'aria-label': 'Link label ' + (i + 1), placeholder: 'LinkedIn, Portfolio, GitHub…', maxlength: 40 });
        a.value = l.label || '';
        a.addEventListener('input', function () { l.label = a.value; changed(); });
        var u = h('input', 'input rsm-input', null, { 'aria-label': 'Link address ' + (i + 1), placeholder: 'linkedin.com/in/your-name', type: 'url', inputmode: 'url' });
        u.value = l.url || '';
        u.addEventListener('input', function () { l.url = u.value; changed(); });
        row.appendChild(a); row.appendChild(u);
        row.appendChild(btn('ps-ib', ic('trash'), function () { B.links.splice(i, 1); draw(); changed(); }, { 'aria-label': 'Remove link ' + (i + 1), title: 'Remove' }));
        list.appendChild(row);
      });
    };
    draw();
    links.appendChild(list);
    links.appendChild(btn('btn btn-sm rsm-add', ic('plus') + '<span>Add a link</span>', function () { if (B.links.length >= RS.MAX.links) return; B.links.push({ label: '', url: '' }); draw(); var ins = $$('.rsm-link-row input', list); if (ins.length) ins[ins.length - 2].focus(); }));
    host.appendChild(links);
  }
  function stepYou(host) {
    var B = st.doc.basics;
    host.appendChild(field('Full name', B.name, function (v) { B.name = v; changed(); }, { f: 'name', autocomplete: 'name', placeholder: 'Your name' }));
    host.appendChild(field('Headline', B.title, function (v) { B.title = v; changed(); }, { f: 'title', placeholder: 'For example: Senior Product Designer', help: 'Usually the job title you want. Tracking systems often match it against the role.' }));
    contactFields(host);
    photoFields(host);
  }
  function photoFields(host) {
    var P = st.doc.photo, des = R.design(st.doc.design);
    var box = h('div', 'rsm-photo');
    box.appendChild(h('span', 'rsm-label', 'Photo <span class="rsm-opt">optional</span>'));
    var row = h('div', 'rsm-photo-row');
    var thumb = h('div', 'rsm-photo-thumb' + (P.src ? '' : ' is-empty'), P.src ? '<img alt="Your photo" src="' + esc(P.src) + '">' : ic('photo'));
    row.appendChild(thumb);
    var acts = h('div', 'rsm-photo-acts');
    var inp = h('input', null, null, { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, 'aria-label': 'Choose a photo' });
    inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) usePhoto(f); });
    acts.appendChild(inp);
    acts.appendChild(btn('btn', ic('upload') + '<span>' + (P.src ? 'Change photo' : 'Add a photo') + '</span>', function () { inp.click(); }, { 'data-act': 'resume-photo' }));
    if (P.src) {
      acts.appendChild(btn('btn btn-quiet', ic('trash') + '<span>Remove</span>', function () { P.src = ''; changed({ rerender: true, now: true }); }));
    }
    row.appendChild(acts);
    box.appendChild(row);
    /* drop a photo on the box */
    box.addEventListener('dragover', function (e) { e.preventDefault(); box.classList.add('is-drag'); });
    box.addEventListener('dragleave', function () { box.classList.remove('is-drag'); });
    box.addEventListener('drop', function (e) { e.preventDefault(); box.classList.remove('is-drag'); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) usePhoto(f); });
    if (P.src) {
      box.appendChild(choice('Shape', P.shape, [{ v: 'circle', label: 'Circle' }, { v: 'rounded', label: 'Rounded' }, { v: 'square', label: 'Square' }], function (v) { P.shape = v; changed({ own: false, now: true }); }));
      box.appendChild(check('Show the photo on the résumé', P.show, function (v) { P.show = v; changed({ own: false, now: true }); }));
    }
    if (!des.photo) box.appendChild(h('p', 'rsm-help rsm-warn', ic('info') + ' The ' + esc(des.name) + ' design has no photo. Designs with one: ' + R.DESIGNS.filter(function (x) { return x.photo; }).map(function (x) { return x.name; }).join(', ') + '.'));
    box.appendChild(h('p', 'rsm-help', 'Leave the photo out for jobs in the US, UK, Canada and Australia, where employers ask for none. It is common in India, Europe and much of Asia. The photo never leaves this device.'));
    host.appendChild(box);
  }
  function usePhoto(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { say('Choose a JPG, PNG or WebP photo.', 3500); return; }
    if (file.size > 30e6) { say('That photo is over 30 MB. Choose a smaller one.', 3500); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      /* a light copy: 640 px on the long edge, JPEG, small enough to keep on this device */
      var max = 640, w = img.naturalWidth, hh = img.naturalHeight, k = Math.min(1, max / Math.max(w, hh));
      var c = d.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hh * k);
      var x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      var q = 0.86, data = c.toDataURL('image/jpeg', q);
      while (data.length > RS.MAX.photo && q > 0.4) { q -= 0.12; data = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(url);
      st.doc.photo.src = data; st.doc.photo.show = true;
      var des = R.design(st.doc.design);
      if (!des.photo) say('Photo added. ' + des.name + ' has no photo: pick a design with one in Design.', 5000);
      changed({ rerender: true, now: true });
    };
    img.onerror = function () { URL.revokeObjectURL(url); say('That photo could not be read in this browser.', 3500); };
    img.src = url;
  }

  /* ---------- step: summary ---------- */
  function stepSummary(host) {
    host.appendChild(richField('Summary', st.doc.summary, function (v) { st.doc.summary = v; changed(); }, { rows: 5, placeholder: 'Product designer with 8 years of experience…',
      help: 'Name your field, years of experience, two results with numbers, and what you want next. Keep it to two or three lines.' }));
    host.appendChild(field('Heading', st.doc.summaryTitle, function (v) { st.doc.summaryTitle = v || 'Summary'; changed(); }, { help: 'Standard headings: Summary, Profile or Professional summary.' }));
  }

  /* ---------- sections and items ---------- */
  function firstOf(type) { return st.doc.sections.filter(function (s) { return s.type === type; })[0] || null; }
  function ensure(type) {
    var s = firstOf(type);
    if (!s) { s = RS.section(type); var at = RS.ORDER.indexOf(type), idx = st.doc.sections.length; st.doc.sections.some(function (x, i) { if (RS.ORDER.indexOf(x.type) > at) { idx = i; return true; } return false; }); st.doc.sections.splice(idx, 0, s); }
    return s;
  }
  var STARTERS = {
    experience: ['Led', 'Built', 'Cut costs by', 'Grew revenue by', 'Launched', 'Improved', 'Managed a team of'],
    projects: ['Built', 'Designed', 'Shipped', 'Used'],
    volunteer: ['Organised', 'Taught', 'Raised']
  };
  function itemSummary(sec, it) {
    var T = RS.TYPES[sec.type].item;
    var a = T === 'school' ? it.degree : (it.role || it.name || it.items || RS.plain(it.text).slice(0, 60));
    var b = T === 'skill' ? '' : (it.org || ''), dt = RS.range(it, st.doc.dateStyle);
    return { a: a || 'New ' + (T === 'job' ? 'job' : T === 'school' ? 'entry' : 'item'), b: [b, dt].filter(Boolean).join(' · ') };
  }
  function itemFields(host, sec, it) {
    var T = RS.TYPES[sec.type].item, F = RS.FIELDS[T], half = 0;
    var grid = h('div', 'rsm-grid2');
    F.forEach(function (f) {
      var key = f[0], label = f[1], kind = f[2];
      if (kind === 'long') {
        if (grid.childNodes.length) { host.appendChild(grid); grid = h('div', 'rsm-grid2'); }
        if (T === 'skill') host.appendChild(field(label, it[key], function (v) { it[key] = v; changed(); }, { long: true, rows: 2, help: 'Separate with commas: Figma, Prototyping, User research.' }));
        else host.appendChild(richField(label, it[key], function (v) { it[key] = v; changed(); }, { rows: 4, tip: 'Bullets work best', starters: STARTERS[sec.type], help: T === 'job' ? 'Three to five bullets. Start with a verb, end with a number: “Cut onboarding time by 30%”.' : '' }));
        return;
      }
      if (kind === 'date') {
        var cur = key === 'end' && T === 'job';
        grid.appendChild(monthField(label, it[key], function (v) { it[key] = v; changed(); }, { disabled: cur && it.current }));
        if (cur) {
          var ck = check('I work here now', it.current, function (v) { it.current = v; changed({ rerender: !!st.pop ? false : false }); var inp = ck.previousSibling && $('input', ck.previousSibling); if (inp) inp.disabled = v; });
          ck.classList.add('rsm-current');
          grid.appendChild(ck);
        }
        return;
      }
      if (kind === 'level') {
        var levels = T === 'language' ? RS.LANG_LEVELS : RS.LEVELS;
        var sel = h('select', 'input rsm-input', null, { id: nid('rl') });
        levels.forEach(function (lv, i) { sel.appendChild(h('option', null, esc(lv || (T === 'language' ? 'Not shown' : 'Not shown')), { value: i })); });
        sel.value = String(it.level || 0);
        sel.addEventListener('change', function () { it.level = parseInt(sel.value, 10) || 0; changed(); });
        var w = h('div', 'rsm-field is-half'); w.appendChild(h('label', null, esc(label), { for: sel.id })); w.appendChild(sel);
        if (T === 'skill') w.appendChild(h('p', 'rsm-help', 'Shown as dots or bars in some designs, always with the word.'));
        grid.appendChild(w);
        return;
      }
      grid.appendChild(field(label, it[key], function (v) { it[key] = v; changed(); var sm = host.closest && host.closest('.rsm-item'); if (sm) { var s = itemSummary(sec, it); $('.rsm-item-a', sm).textContent = s.a; $('.rsm-item-b', sm).textContent = s.b; } }, { half: true, f: key }));
    });
    if (grid.childNodes.length) host.appendChild(grid);
  }
  function itemCard(sec, it, i, list, redraw) {
    var det = h('details', 'rsm-item' + (it.hidden ? ' is-hidden' : ''), null, { 'data-item': it.id });
    if (st.openItem === it.id || (list.length === 1 && !RS.itemText(it))) det.open = true;
    var s = itemSummary(sec, it);
    var sm = h('summary', 'rsm-item-sum', '<span class="rsm-item-t"><span class="rsm-item-a">' + esc(s.a) + '</span><span class="rsm-item-b">' + esc(s.b) + '</span></span>');
    var acts = h('span', 'rsm-item-acts');
    var stop = function (fn) { return function (e) { e.preventDefault(); e.stopPropagation(); fn(); }; };
    acts.appendChild(btn('ps-ib', ic('up'), stop(function () { if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); redraw(); changed(); } }), { 'aria-label': 'Move up', title: 'Move up', disabled: i === 0 }));
    acts.appendChild(btn('ps-ib', ic('down'), stop(function () { if (i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); redraw(); changed(); } }), { 'aria-label': 'Move down', title: 'Move down', disabled: i === list.length - 1 }));
    acts.appendChild(btn('ps-ib', ic(it.hidden ? 'eyeoff' : 'eye'), stop(function () { it.hidden = !it.hidden; redraw(); changed(); }), { 'aria-label': it.hidden ? 'Show on the résumé' : 'Hide from the résumé', title: it.hidden ? 'Hidden: show it' : 'Hide', 'aria-pressed': String(!!it.hidden) }));
    acts.appendChild(btn('ps-ib', ic('copy'), stop(function () { var c = RS.clone(it); c.id = RS.uid('i'); list.splice(i + 1, 0, c); st.openItem = c.id; redraw(); changed(); }), { 'aria-label': 'Duplicate', title: 'Duplicate' }));
    acts.appendChild(btn('ps-ib', ic('trash'), stop(function () {
      var removed = list.splice(i, 1)[0]; redraw(); changed();
      say('Removed “' + s.a + '”.', 4000);
      if (PS.sayAction) PS.sayAction('Undo', function () { list.splice(i, 0, removed); redraw(); changed(); });
    }), { 'aria-label': 'Delete', title: 'Delete' }));
    sm.appendChild(acts);
    det.appendChild(sm);
    var body = h('div', 'rsm-item-body');
    det.appendChild(body);
    var filled = false;
    var fill = function () { if (filled) return; filled = true; itemFields(body, sec, it); };
    if (det.open) fill();
    det.addEventListener('toggle', function () { if (det.open) fill(); });
    return det;
  }
  var ADD_LABEL = { job: 'Add a job', school: 'Add education', skill: 'Add a skill group', project: 'Add a project', cert: 'Add a certificate', award: 'Add an award', language: 'Add a language', pub: 'Add a publication', text: 'Add text', ref: 'Add a reference', entry: 'Add an entry' };
  function itemsEditor(host, sec) {
    var T = RS.TYPES[sec.type].item, wrap = h('div', 'rsm-items');
    var redraw = function () {
      wrap.innerHTML = '';
      sec.items.forEach(function (it, i) { wrap.appendChild(itemCard(sec, it, i, sec.items, redraw)); });
      if (!sec.items.length) wrap.appendChild(h('p', 'rsm-empty', 'Nothing here yet.'));
    };
    redraw();
    host.appendChild(wrap);
    host.appendChild(btn('btn rsm-add', ic('plus') + '<span>' + esc(ADD_LABEL[T] || 'Add') + '</span>', function () {
      if (sec.items.length >= RS.MAX.items) return;
      var it = RS.item(T, T === 'skill' ? { name: '', items: '' } : {});
      if (T === 'job' || T === 'school' || T === 'project') sec.items.unshift(it); else sec.items.push(it);
      st.openItem = it.id; redraw(); st.openItem = null; changed();
      var f = $('[data-item="' + it.id + '"] input', wrap); if (f) f.focus();
    }, { 'data-add': sec.type }));
  }
  function sectionHeadFields(host, sec) {
    var stdName = RS.TYPES[sec.type].title;
    var f = field('Heading', sec.title, function (v, inp) {
      sec.title = v || stdName; changed();
      var warn = $('.rsm-warn', f);
      var ok = !!RS.STANDARD[(v || '').trim().toLowerCase()];
      warn.hidden = ok;
    }, { help: '' });
    var warn = h('p', 'rsm-help rsm-warn', ic('alert') + ' Tracking systems may not recognise this heading. Standard: ' + esc([stdName].concat(RS.TYPES[sec.type].alt).join(', ')) + '.');
    warn.hidden = !!RS.STANDARD[sec.title.trim().toLowerCase()];
    f.appendChild(warn);
    host.appendChild(f);
    host.appendChild(check('Show this section', !sec.hidden, function (v) { sec.hidden = !v; changed(); }));
    var des = R.design(st.doc.design);
    if (des.layout !== 'single') host.appendChild(choice('Column', sec.side || '', [{ v: '', label: 'Automatic' }, { v: 'main', label: 'Main column' }, { v: 'side', label: 'Side column' }], function (v) { sec.side = v; changed({ own: false, now: true }); }));
  }
  function stepSection(host, type) {
    var sec = ensure(type);
    if (type === 'skills') host.appendChild(h('p', 'rsm-tip', ic('sparkle') + '<span>Paste the job advert in the last step to see which of its words your résumé is missing.</span>'));
    itemsEditor(host, sec);
    var more = h('details', 'rsm-fold');
    more.appendChild(h('summary', null, 'Heading and visibility'));
    var mb = h('div', 'rsm-fold-body');
    sectionHeadFields(mb, sec);
    more.appendChild(mb);
    host.appendChild(more);
  }

  /* ---------- step: more sections ---------- */
  function stepMore(host) {
    var doc = st.doc;
    host.appendChild(h('h4', 'rsm-sub', 'Your sections, in order'));
    var ol = h('ol', 'rsm-secs');
    var draw = function () {
      ol.innerHTML = '';
      doc.sections.forEach(function (s, i) {
        var li = h('li', 'rsm-sec' + (s.hidden ? ' is-hidden' : ''));
        var det = h('details', 'rsm-sec-det');
        if (st.openSec === s.id) det.open = true;
        var sum = h('summary', 'rsm-sec-sum', '<span class="rsm-sec-t"><strong>' + esc(s.title) + '</strong><small>' + s.items.filter(function (x) { return !x.hidden; }).length + ' ' + (s.items.length === 1 ? 'entry' : 'entries') + (s.hidden ? ' · hidden' : '') + '</small></span>');
        var acts = h('span', 'rsm-item-acts');
        var stop = function (fn) { return function (e) { e.preventDefault(); e.stopPropagation(); fn(); }; };
        acts.appendChild(btn('ps-ib', ic('up'), stop(function () { if (i > 0) { doc.sections.splice(i - 1, 0, doc.sections.splice(i, 1)[0]); draw(); changed(); } }), { 'aria-label': 'Move ' + s.title + ' up', disabled: i === 0 }));
        acts.appendChild(btn('ps-ib', ic('down'), stop(function () { if (i < doc.sections.length - 1) { doc.sections.splice(i + 1, 0, doc.sections.splice(i, 1)[0]); draw(); changed(); } }), { 'aria-label': 'Move ' + s.title + ' down', disabled: i === doc.sections.length - 1 }));
        acts.appendChild(btn('ps-ib', ic('trash'), stop(function () {
          if (s.items.some(function (x) { return RS.itemText(x); }) && !global.confirm('Delete the section “' + s.title + '” and everything in it?')) return;
          doc.sections.splice(i, 1); draw(); changed();
        }), { 'aria-label': 'Delete ' + s.title }));
        sum.appendChild(acts);
        det.appendChild(sum);
        var body = h('div', 'rsm-sec-body'), done = false;
        var fill = function () { if (done) return; done = true; sectionHeadFields(body, s); itemsEditor(body, s); };
        if (det.open) fill();
        det.addEventListener('toggle', function () { if (det.open) { st.openSec = s.id; fill(); } });
        det.appendChild(body);
        li.appendChild(det);
        ol.appendChild(li);
      });
    };
    draw();
    host.appendChild(ol);
    host.appendChild(h('h4', 'rsm-sub', 'Add a section'));
    var grid = h('div', 'rsm-addgrid');
    RS.ORDER.forEach(function (t) {
      var T = RS.TYPES[t];
      grid.appendChild(btn('rsm-addcard', '<strong>' + esc(T.title) + '</strong><small>' + esc(T.blurb) + '</small>', function () {
        var s = RS.section(t);
        s.items.push(RS.item(T.item, {}));
        doc.sections.push(s); st.openSec = s.id; draw(); changed();
        var li = ol.lastChild; if (li) { li.scrollIntoView({ block: 'center', behavior: 'smooth' }); var f = $('input', li); if (f) f.focus({ preventScroll: true }); }
      }, { 'data-add-sec': t }));
    });
    host.appendChild(grid);
  }

  /* ---------- step: check and download ---------- */
  function stepFinish(host) {
    var doc = st.doc;
    var top = h('div', 'rsm-score');
    host.appendChild(top);
    var list = h('ul', 'rsm-checks', null, { 'aria-live': 'polite' });
    host.appendChild(list);
    /* job description match */
    var jd = h('div', 'rsm-job');
    jd.appendChild(h('h4', 'rsm-sub', 'Match a job advert'));
    jd.appendChild(field('Paste the job advert', doc.job, function (v) { doc.job = v; clearTimeout(st.jobT); st.jobT = setTimeout(drawJob, 250); changed({ own: false }); }, { long: true, rows: 5, placeholder: 'Paste the description of the job you are applying for…', help: 'Compared on this device with your résumé. Nothing is sent anywhere.' }));
    var res = h('div', 'rsm-job-res', null, { 'aria-live': 'polite' });
    jd.appendChild(res);
    host.appendChild(jd);
    var drawJob = function () {
      res.innerHTML = '';
      if (!doc.job.trim()) return;
      var k = RS.keywords(doc.job, doc);
      if (!k.total) { res.appendChild(h('p', 'rsm-help', 'Paste a longer advert to compare.')); return; }
      res.appendChild(h('p', 'rsm-job-score', '<strong>' + k.score + '%</strong> of the advert’s main words are in your résumé (' + k.found.length + ' of ' + k.total + ').'));
      if (k.missing.length) {
        res.appendChild(h('p', 'rsm-label', 'Missing: add the ones that are true for you'));
        var g = h('div', 'rsm-kws');
        k.missing.forEach(function (w) {
          g.appendChild(btn('rsm-kw is-miss', ic('plus') + '<span>' + esc(w) + '</span>', function () {
            var s = ensure('skills');
            var it = s.items[0] || (s.items.push(RS.item('skill', { name: 'Skills', items: '' })), s.items[0]);
            it.items = (it.items ? it.items.replace(/[,\s]+$/, '') + ', ' : '') + w.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
            changed({ now: true }); drawJob();
            say('Added “' + w + '” to Skills. Mention it in a bullet too if you can.', 3500);
          }, { title: 'Add to Skills' }));
        });
        res.appendChild(g);
      }
      if (k.found.length) {
        res.appendChild(h('p', 'rsm-label', 'Already there'));
        var g2 = h('div', 'rsm-kws');
        k.found.forEach(function (w) { g2.appendChild(h('span', 'rsm-kw is-hit', ic('check') + '<span>' + esc(w) + '</span>')); });
        res.appendChild(g2);
      }
    };
    drawJob();
    /* options */
    var opt = h('details', 'rsm-fold');
    opt.appendChild(h('summary', null, 'Text size, spacing and dates'));
    var ob = h('div', 'rsm-fold-body');
    ob.appendChild(choice('Text size', String(doc.scale), [{ v: '0.92', label: 'Smaller' }, { v: '1', label: 'Normal' }, { v: '1.08', label: 'Larger' }], function (v) { doc.scale = parseFloat(v); changed({ own: false, now: true }); }));
    ob.appendChild(choice('Spacing', doc.spacing, [{ v: 'compact', label: 'Compact' }, { v: 'normal', label: 'Normal' }, { v: 'airy', label: 'Airy' }], function (v) { doc.spacing = v; changed({ own: false, now: true }); }));
    ob.appendChild(choice('Dates', doc.dateStyle, [{ v: 'short', label: 'Mar 2024' }, { v: 'long', label: 'March 2024' }, { v: 'num', label: '03/2024' }, { v: 'year', label: '2024' }], function (v) { doc.dateStyle = v; changed({ own: false, now: true }); }));
    opt.appendChild(ob);
    host.appendChild(opt);
    /* downloads */
    host.appendChild(h('h4', 'rsm-sub', 'Download'));
    var des = R.design(doc.design);
    var dl = h('div', 'rsm-dls');
    dl.appendChild(dlCard('PDF', des.layout === 'single' ? 'The design as you see it. One column, so it is also the best copy for online forms.' : 'The design as you see it, for email and print.', function (b) { downloadPdf(false, b); }, 'resume-pdf-2', true));
    if (des.layout !== 'single' || des.header === 'band' || des.header === 'block') dl.appendChild(dlCard('ATS copy (PDF)', 'One column in the same fonts and colour, no photo: for job portals and tracking systems.', function (b) { downloadPdf(true, b); }, 'resume-ats'));
    dl.appendChild(dlCard('Edit in the PDF Studio', 'Open the finished PDF here to sign it, add pages such as certificates, or merge it with a cover letter.', function (b) { openInStudio(b); }, 'resume-studio'));
    dl.appendChild(dlCard('LaTeX', 'Source for Overleaf or pdfLaTeX' + (doc.photo.src && des.photo ? ', zipped with your photo.' : '.'), downloadLatex, 'resume-latex'));
    dl.appendChild(dlCard('Plain text', 'For forms that ask you to paste your résumé.', function () { saveBlob(new Blob([RS.text(doc) + '\n'], { type: 'text/plain;charset=utf-8' }), RS.fileBase(doc) + '.txt'); }, 'resume-txt'));
    dl.appendChild(dlCard('JSON Resume', 'Your data in the open JSON Resume format, to import here or elsewhere later.', function () { saveBlob(new Blob([JSON.stringify(RS.toJsonResume(doc), null, 2)], { type: 'application/json' }), RS.fileBase(doc) + '.json'); }, 'resume-json'));
    host.appendChild(dl);
    /* what a parser reads */
    var read = h('details', 'rsm-fold rsm-read');
    read.appendChild(h('summary', null, 'See what a tracking system reads'));
    var rb = h('div', 'rsm-fold-body');
    rb.appendChild(h('p', 'rsm-help', 'This is the text read back from the PDF itself, in the order a parser meets it.'));
    var pre = h('pre', 'rsm-readout', 'Open to read the PDF…');
    rb.appendChild(pre);
    read.appendChild(rb);
    read.addEventListener('toggle', function () { if (read.open) readBack(pre); });
    host.appendChild(read);
    refreshCheck();
  }
  function dlCard(title, text, fn, act, primary) {
    var b = btn('rsm-dl-card' + (primary ? ' is-primary' : ''), '<span class="rsm-dl-ic">' + ic('download') + '</span><span class="rsm-dl-t"><strong>' + esc(title) + '</strong><small>' + esc(text) + '</small></span>', function () { fn(b); }, { 'data-act': act });
    return b;
  }
  function refreshCheck() {
    if (!st || !W) return;
    var top = $('.rsm-score', W), list = $('.rsm-checks', W);
    if (!top || !list) return;
    var des = R.design(st.doc.design), items = RS.check(st.doc, des), score = RS.score(items);
    var fix = items.filter(function (x) { return x.level === 'fix'; }).length, warn = items.filter(function (x) { return x.level === 'warn'; }).length;
    top.innerHTML = '<div class="rsm-ring" style="--p:' + score + '"><span><strong>' + score + '</strong><small>ATS check</small></span></div>' +
      '<div><p class="rsm-score-t">' + (fix ? esc(fix + ' to fix, ' + warn + ' to consider') : warn ? esc(warn + ' suggestions') : 'Ready to send') + '</p>' +
      '<p class="rsm-help">Checks the things tracking systems trip over: contact details, standard headings, dates, bullets and length. It cannot promise how any one system scores you.</p></div>';
    list.innerHTML = '';
    items.forEach(function (x) { list.appendChild(h('li', 'rsm-ck is-' + x.level, ic(x.level === 'ok' ? 'check' : 'alert') + '<span>' + esc(x.text) + '</span>')); });
  }
  function readBack(pre) {
    pre.textContent = 'Reading the PDF…';
    var lib = global.pdfjsLib ? Promise.resolve() : Promise.resolve(LE.lazy(root() + 'assets/vendor/pdf.min.js'));
    lib.then(function () {
      if (global.pdfjsLib && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) global.pdfjsLib.GlobalWorkerOptions.workerSrc = root() + 'assets/vendor/pdf.worker.min.js';
      var des = R.design(st.doc.design);
      return R.pdf(RS.clone(st.doc), { ats: des.layout !== 'single' });
    }).then(function (out) {
      return global.pdfjsLib.getDocument({ data: out.bytes, isEvalSupported: false }).promise;
    }).then(function (pdf) {
      var jobs = [];
      for (var i = 1; i <= pdf.numPages; i++) jobs.push(pdf.getPage(i).then(function (pg) { return pg.getTextContent(); }));
      return Promise.all(jobs);
    }).then(function (pages) {
      /* Lines are told apart by where the text sits, as a parser does. The reader's own end-of-line mark is missing
         after a very large name (Editorial and the other big-name designs), which ran "Obi" into "Head baker". */
      pre.textContent = pages.map(function (tc) {
        var out = '', last = null;
        tc.items.forEach(function (it) {
          var t = it.transform || [], y = t[5], x = t[4], size = Math.abs(t[3]) || it.height || 10;
          if (last && it.str && !/\n$/.test(out)) {
            var tall = Math.max(size, last.size);
            if (typeof y === 'number' && Math.abs(y - last.y) > tall * 0.5) out += '\n';
            else if (typeof x === 'number' && x - last.end > tall * 0.18 && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' ';
          }
          out += it.str + (it.hasEOL ? '\n' : '');
          if (it.str && typeof y === 'number') last = { y: y, end: x + (it.width || 0), size: size };
        });
        return out;
      }).join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    }).catch(function (e) { pre.textContent = 'The PDF could not be read back: ' + (e && e.message ? e.message : e); });
  }

  /* ---------- downloads ---------- */
  function downloadPdf(ats, b) {
    if (!st) return Promise.resolve();
    if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); }
    var doc = RS.clone(st.doc);
    if (doc.sampleMark && !global.confirm('This is still the sample résumé. Download it anyway? (It has a SAMPLE mark.)')) { if (b) { b.disabled = false; b.removeAttribute('aria-busy'); } return Promise.resolve(); }
    return R.pdf(doc, { ats: !!ats }).then(function (out) {
      saveBlob(new Blob([out.bytes], { type: 'application/pdf' }), out.name);
      save(true);
      if (PS.resume) PS.resume.lastPdf = { name: out.name, size: out.bytes.length, pages: out.pages };
      say('Downloaded ' + out.name + ' (' + out.pages + (out.pages === 1 ? ' page' : ' pages') + ')' + (out.warnings.length ? '. ' + out.warnings[0].text : '.'), 4000);
    }).catch(function (e) {
      say('The PDF could not be made: ' + (e && e.message ? e.message : e), 6000);
    }).then(function () { if (b) { b.disabled = false; b.removeAttribute('aria-busy'); } });
  }
  /* the finished PDF opens in the PDF Studio as an ordinary document */
  function openInStudio(b) {
    if (!st) return Promise.resolve();
    if (b) b.disabled = true;
    var doc = RS.clone(st.doc);
    return R.pdf(doc).then(function (out) {
      var file = new File([out.bytes], out.name, { type: 'application/pdf' });
      close();
      if (PS.openPanel) PS.openPanel('');
      return PS.addFiles([file]);
    }).catch(function (e) { say('The PDF could not be made: ' + (e && e.message ? e.message : e), 6000); })
      .then(function () { if (b) b.disabled = false; });
  }
  function downloadLatex(b) {
    if (!st) return;
    if (b) b.disabled = true;
    var doc = RS.clone(st.doc);
    var ready = LE.resumeLatex ? Promise.resolve() : Promise.resolve(LE.lazy(root() + 'assets/js/le-resume-latex.js'));
    ready.then(function () { return LE.resumeLatex.file(doc, R.design(doc.design)); }).then(function (f) {
      saveBlob(f.blob, f.name);
      if (PS.resume) PS.resume.lastLatex = f.name;
      say('Downloaded ' + f.name + '. Open it in Overleaf or run pdflatex.', 4500);
    }).catch(function (e) { say('The LaTeX file could not be made: ' + (e && e.message ? e.message : e), 6000); })
      .then(function () { if (b) b.disabled = false; });
  }

  /* ---------- deep links: pdf-studio/?panel=resume&design=<id>&mode=steps|page&step=<n> ---------- */
  function q(name) { try { return new URLSearchParams(location.search).get(name); } catch (e) { return null; } }
  if (q('panel') === 'resume' && (q('design') || q('mode') || q('new'))) {
    setTimeout(function () {
      var des = q('design'), step = parseInt(q('step'), 10);
      openNew({ mode: q('mode') === 'page' ? 'page' : 'steps', design: des && R.design(des).id === des ? des : null, step: isFinite(step) ? step : (des ? 1 : 0) });
    }, 0);
  }

  PS.resume = { open: openNew, openEditor: openEditor, openInStudio: openInStudio, close: close, goStep: goStep, setMode: setMode, toMarkup: toMarkup, fillRich: fillRich, get doc() { return st && st.doc; }, STEPS: STEPS };
})(typeof window !== 'undefined' ? window : globalThis);
