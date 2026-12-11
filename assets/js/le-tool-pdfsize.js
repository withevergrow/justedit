/* JustEdit: compress a PDF on its own page (/compress-pdf/ and the compress-pdf-to-<size>/ pages). The same engine as the
   PDF Studio's "Compress to a size" job (le-pdf-bulk.js, LE.pdfBulk.compress), loaded with le-pdf.js only when a PDF is
   chosen. A page's size comes from its data-tw-opts ({"target":"200kb"}); the general page lets the person choose.
   "Open in PDF Studio" hands the original file to the studio's compress job (meta.files, see le-pdf-studio.js boot).
   The original file is never changed and nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="pdfsize"]');
  var K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]');
  var h = K.h, LE = window.LE = window.LE || {};
  /* Decimal sizes (1 KB = 1,000 bytes), the same as LE.pdfBulk.presets: the stricter reading. */
  var TARGETS = [['10mb', 'Email (10 MB)'], ['2mb', 'Under 2 MB'], ['1mb', 'Under 1 MB'], ['500kb', 'Under 500 KB'], ['300kb', 'Under 300 KB'], ['200kb', 'Under 200 KB'], ['100kb', 'Under 100 KB'], ['50kb', 'Under 50 KB']];
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var opts = {};
  try { opts = JSON.parse(root.getAttribute('data-tw-opts') || '{}') || {}; } catch (e) { opts = {}; }
  function known(t) { return TARGETS.some(function (x) { return x[0] === t; }); }
  var fixed = known(opts.target) ? opts.target : null;
  var S = { file: null, target: fixed || '2mb', strip: false, busy: false, ac: null, out: null, report: null, name: '' };
  function bytesOf(t) { var m = /^(\d+)(kb|mb)$/.exec(t); return +m[1] * (m[2] === 'mb' ? 1e6 : 1e3); }
  function label(t) { return TARGETS.filter(function (x) { return x[0] === t; })[0][1]; }
  /* Rounded up, so a file a little over a limit never reads as the limit. */
  function size(n) { return n >= 1e6 ? (Math.ceil(n / 1e4) / 100).toFixed(2).replace(/\.?0+$/, '') + ' MB' : Math.max(1, Math.ceil(n / 1e3)) + ' KB'; }

  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a PDF here', sub: 'It is read in this tab and stays on this device.', button: 'Choose a PDF', accept: '.pdf,application/pdf', onFiles: function (fs) { openFile(fs[0]); } });
  ui.appendChild(drop.el);
  var dropErr = h('<div class="tw-err" role="alert" hidden></div>');
  ui.appendChild(dropErr);

  var work = h('<div class="tw-doc" hidden>' +
    '<div class="tw-file"><span class="tw-file-t"><b data-tw-name></b><small data-tw-size></small></span><button type="button" class="btn btn-sm" data-tw-new>Another PDF</button></div>' +
    '<div class="tw-sec"><h3 class="tw-sec-h">Target size</h3><div class="tw-opts" data-tw-targets role="group" aria-label="Target size"></div>' +
      '<label class="tw-check"><input type="checkbox" data-tw-strip><span>Remove author and dates</span></label></div>' +
    '<div class="tw-actions" data-tw-gorow><button type="button" class="btn btn-gold" data-tw-go>Compress</button></div>' +
    '<div class="tw-prog" data-tw-prog hidden><p data-tw-stage>Getting ready…</p><div class="tw-meter is-wait"><i></i></div><button type="button" class="btn btn-sm" data-tw-cancel>Cancel</button></div>' +
    '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
    '<div class="tw-result" data-tw-result hidden></div>' +
    '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p>' +
    '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in PDF Studio</span>' + ARROW + '</button><p>Takes this PDF along. Compress several at once, type your own size, or edit, sign and merge it.</p></div>' +
    '</div>');
  ui.appendChild(work);
  function q(s) { return work.querySelector(s); }
  var prog = q('[data-tw-prog]'), result = q('[data-tw-result]'), status = q('[data-tw-status]'), goBtn = q('[data-tw-go]');
  function say(t) { status.textContent = t; }
  function showErr(t, where) { var b = where || q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; }
  function hideErr() { q('[data-tw-err]').hidden = true; dropErr.hidden = true; }

  var targets = q('[data-tw-targets]');
  TARGETS.forEach(function (t) {
    var b = h('<button type="button" class="tw-chip"></button>');
    b.textContent = t[1]; b.setAttribute('data-target', t[0]);
    b.onclick = function () { if (!S.busy) setTarget(t[0]); };
    targets.appendChild(b);
  });
  function setTarget(t) {
    if (!known(t)) return;
    var changed = t !== S.target;
    S.target = t;
    [].forEach.call(targets.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-target') === t)); });
    goBtn.textContent = 'Compress to ' + label(t).replace(/^Under |^Email \(|\)$/g, '');
    if (changed && S.out) { clear(); say('Size changed. Press Compress to make a new copy.'); }
  }
  q('[data-tw-strip]').addEventListener('change', function (e) { S.strip = e.target.checked; if (S.out) { clear(); say('Press Compress to make a new copy.'); } });
  function clear() { S.out = null; S.report = null; result.hidden = true; q('[data-tw-gorow]').hidden = false; }
  setTarget(S.target);

  function engine() {
    if (LE.pdfBulk && LE.pdfBulk.compress) return Promise.resolve(LE.pdfBulk);
    return K.load('assets/js/le-pdf.js').then(function () { return K.load('assets/js/le-pdf-bulk.js'); }).then(function () { if (!LE.pdfBulk) throw new Error('engine'); return LE.pdfBulk; });
  }
  function openFile(file) {
    if (!file || S.busy) return;
    hideErr();
    if (!/pdf$/i.test(file.type || '') && !/\.pdf$/i.test(file.name || '')) { showErr(['That is not a PDF', 'Choose a file that ends in .pdf.'], dropErr); return; }
    S.file = file; clear(); say('');
    q('[data-tw-name]').textContent = file.name || 'document.pdf';
    q('[data-tw-size]').textContent = size(file.size) + ' now';
    drop.el.hidden = true; work.hidden = false;
    try { work.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
    /* A page for one size starts at once; the general page waits for a choice. */
    if (fixed) run(false); else { engine().catch(function () {}); try { goBtn.focus({ preventScroll: true }); } catch (e) { /* fine */ } }
  }
  function setStage(t, f) {
    q('[data-tw-stage]').textContent = t;
    var m = prog.querySelector('.tw-meter');
    m.classList.toggle('is-wait', f == null);
    m.querySelector('i').style.width = f == null ? '' : Math.round(f * 100) + '%';
  }
  function run(pictures) {
    if (!S.file || S.busy) return Promise.resolve();
    hideErr(); result.hidden = true; say('');
    S.busy = true; S.ac = new AbortController();
    q('[data-tw-gorow]').hidden = true; prog.hidden = false; setStage('Getting ready…', null);
    var file = S.file, limit = bytesOf(S.target);
    return engine().then(function (B) {
      return B.compress(file, { targetBytes: limit, stripMetadata: S.strip, allowRaster: !!pictures, name: file.name, signal: S.ac.signal, onProgress: function (done, total, what) {
        setStage(/^Images/.test(what || '') ? 'Making the photos lighter…' : /^Clean/.test(what || '') ? 'Tidying the file…' : pictures ? 'Turning pages into pictures…' : 'Nearly done…', total ? Math.min(1, done / total) : null);
      } });
    }).then(function (res) {
      S.busy = false; prog.hidden = true;
      if (file !== S.file) return;
      S.out = res.bytes; S.report = res.report;
      S.name = K.baseName(file.name) + (res.report.rasterized ? '-compressed-pictures.pdf' : '-compressed.pdf');
      drawResult(limit, !!pictures);
    }, function (e) {
      S.busy = false; prog.hidden = true; q('[data-tw-gorow]').hidden = false;
      if (e && (e.cancelled || e.name === 'AbortError')) { say('Cancelled. Nothing was saved.'); return; }
      if (e && e.code === 'password') showErr(['This PDF is locked', 'It needs its password before it can be made smaller. Remove the password first, then compress it.']);
      else if (e && /could not be read as a PDF/.test((e && e.message) || '')) showErr(['This file could not be read', 'It does not look like a PDF, or it is damaged. Try another file.']);
      else showErr(['The compressor stopped', 'Something went wrong and nothing was saved. Check your connection the first time you use it, then try again.']);
    });
  }
  function drawResult(limit, pictures) {
    var r = S.report, n = S.out.length, saved = r.originalBytes ? Math.round((1 - n / r.originalBytes) * 100) : 0;
    result.innerHTML = '';
    result.className = 'tw-result' + (r.reached ? '' : ' is-warn');
    var head = h('<p class="tw-big"></p>');
    head.textContent = r.reached ? 'Done. It is ' + size(n) + ', under your limit of ' + size(limit) + '.' : 'Still ' + size(n) + '. Your limit is ' + size(limit) + '.';
    result.appendChild(head);
    var line = h('<p></p>');
    line.textContent = 'From ' + size(r.originalBytes) + ' to ' + size(n) + (saved > 0 ? ' (' + saved + '% smaller).' : ' (no smaller).');
    result.appendChild(line);
    var notes = [];
    if (r.images && r.images.recompressed) notes.push(r.images.recompressed + (r.images.recompressed === 1 ? ' picture' : ' pictures') + ' made lighter.');
    if (r.textSelectable) notes.push('Text is still sharp and selectable.');
    /* The line under the list already says what turning pages into pictures costs. */
    r.notes.forEach(function (t) { if (!/cannot be reached without|already tidy/.test(t)) notes.push(t); });
    if (notes.length) { var ul = h('<ul></ul>'); notes.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }); result.appendChild(ul); }
    var row = h('<div class="tw-actions"></div>');
    var dl = h('<button type="button" class="btn" data-tw-dl></button>');
    dl.textContent = 'Download PDF (' + size(n) + ')';
    dl.onclick = function () { K.save(new Blob([S.out], { type: 'application/pdf' }), S.name); say('Saved to Downloads: ' + S.name + ' (' + size(n) + ')'); };
    if (!r.reached && !pictures) {
      var pic = h('<button type="button" class="btn btn-gold" data-tw-pictures>Turn pages into pictures</button>');
      pic.onclick = function () { run(true); };
      row.appendChild(pic); row.appendChild(dl);
      result.appendChild(h('<p>Turning pages into pictures gets much smaller, but the text can no longer be selected or searched, and links stop working.</p>'));
    } else { dl.classList.add('btn-gold'); row.appendChild(dl); }
    result.appendChild(row);
    result.hidden = false;
    say(r.reached ? 'Compressed. Download it below.' : 'This is as small as it gets with the text kept sharp.');
    try { row.firstChild.focus({ preventScroll: true }); } catch (e) { /* fine */ }
  }
  goBtn.addEventListener('click', function () { run(false); });
  q('[data-tw-cancel]').addEventListener('click', function () { if (S.ac) S.ac.abort(); });
  q('[data-tw-new]').addEventListener('click', function () { if (S.ac) S.ac.abort(); S.file = null; clear(); work.hidden = true; drop.el.hidden = false; say(''); drop.pick(); });

  /* The original file goes to the studio's compress job, at the size chosen here. */
  var studioBtn = q('[data-tw-studio]');
  function studioUrl() {
    var u = new URL(root.getAttribute('data-launch') || '../pdf-studio/?panel=bulk&job=compress', location.href);
    u.searchParams.set('target', S.target); u.searchParams.set('from', 'convert');
    return u.href;
  }
  studioBtn.addEventListener('click', function () {
    if (!S.file || studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var name = S.file.name || 'document.pdf';
    K.handOff(null, { name: name, from: 'pdfsize-page', files: [{ blob: S.file, name: name, type: 'application/pdf' }] }).then(function () { location.href = studioUrl(); }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the PDF to the studio. Opening the studio instead; choose the PDF there.');
      setTimeout(function () { location.href = studioUrl().replace(/[?&]from=convert/, ''); }, 1400);
    });
  });

  root.classList.add('is-ready');
  /* A PDF on the page is work: a site update waits rather than reloading it away. */
  K.busy('Compress PDF', function () { return !!S.file; });
  /* For tests and agents. */
  window.LEPdfSizePage = { open: openFile, run: run, setTarget: setTarget, studioUrl: studioUrl,
    state: function () { return { file: !!S.file, target: S.target, targetBytes: bytesOf(S.target), fixed: !!fixed, busy: S.busy, done: !!S.out, bytes: S.out ? S.out.length : 0, reached: !!(S.report && S.report.reached), rasterized: !!(S.report && S.report.rasterized), name: S.name }; } };
})();
