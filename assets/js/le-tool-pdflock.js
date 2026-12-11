/* JustEdit: password-protect (or unlock) a PDF on its own page (/password-protect-pdf/). The same engine as the PDF
   Studio's "Password-protect or unlock" job (le-pdf-bulk.js, LE.pdfBulk.protect and unlock, AES-256), loaded with
   le-pdf.js only when a PDF is chosen. The password lives only in the two boxes on this page: it is never stored
   (no localStorage, no IndexedDB), never sent, and never part of the record handed to the studio. "Open in PDF Studio"
   hands over the original file only. The original file is never changed and nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="pdflock"]');
  var K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]');
  var h = K.h, LE = window.LE = window.LE || {};
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var S = { file: null, mode: 'add', busy: false, out: null, name: '', locked: false };
  var seq = 0;
  function field(label, key, fresh) {
    var id = 'tw-pw-' + (++seq);
    return '<div class="tw-pw" data-tw-f="' + key + '"><label for="' + id + '">' + label + '</label><div class="tw-pw-row">' +
      '<input id="' + id + '" type="password" autocomplete="' + (fresh ? 'new-password' : 'off') + '" spellcheck="false" autocapitalize="off" autocorrect="off" data-secret="1">' +
      '<button type="button" class="btn btn-sm" data-tw-show aria-pressed="false">Show</button></div></div>';
  }

  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a PDF here', sub: 'It is read in this tab. The file and the password stay on this device.', button: 'Choose a PDF', accept: '.pdf,application/pdf', onFiles: function (fs) { openFile(fs[0]); } });
  ui.appendChild(drop.el);
  var dropErr = h('<div class="tw-err" role="alert" hidden></div>');
  ui.appendChild(dropErr);

  var work = h('<div class="tw-doc" hidden>' +
    '<div class="tw-file"><span class="tw-file-t"><b data-tw-name></b><small data-tw-size></small></span><button type="button" class="btn btn-sm" data-tw-new>Another PDF</button></div>' +
    '<div class="tw-seg" role="group" aria-label="What to do" data-tw-mode><button type="button" data-mode="add" aria-pressed="true">Add a password</button><button type="button" data-mode="remove" aria-pressed="false">Remove a password</button></div>' +
    '<div class="tw-sec" data-tw-add>' + field('Password to open the PDF', 'pw', true) + '<p class="tw-strength" data-tw-strength aria-live="polite"></p>' + field('Type it again', 'pw2', true) +
      '<p class="tw-strength is-bad" data-tw-mismatch aria-live="polite"></p>' +
      '<p class="tw-callout"><b>Keep the password safe.</b> If it is lost, nobody can open the file again: not JustEdit, not anyone. Send it to the reader another way than the PDF, for example by text message.</p></div>' +
    '<div class="tw-sec" data-tw-remove hidden>' + field('Current password', 'cur', false) + '<p class="tw-note">You need the password to take it off. The unlocked copy opens without one.</p></div>' +
    '<div class="tw-actions" data-tw-gorow><button type="button" class="btn btn-gold" data-tw-go>Protect PDF</button></div>' +
    '<div class="tw-prog" data-tw-prog hidden><p data-tw-stage>Working…</p><div class="tw-meter is-wait"><i></i></div></div>' +
    '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
    '<div class="tw-result" data-tw-result hidden></div>' +
    '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p>' +
    '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in PDF Studio</span>' + ARROW + '</button><p>Takes this PDF along, not the password. Lock several at once, or choose what readers may do, such as printing and copying.</p></div>' +
    '</div>');
  ui.appendChild(work);
  function q(s) { return work.querySelector(s); }
  function inp(key) { return q('[data-tw-f="' + key + '"] input'); }
  var pw = inp('pw'), pw2 = inp('pw2'), cur = inp('cur');
  var prog = q('[data-tw-prog]'), result = q('[data-tw-result]'), status = q('[data-tw-status]'), goBtn = q('[data-tw-go]'), strength = q('[data-tw-strength]'), mismatch = q('[data-tw-mismatch]');
  function say(t) { status.textContent = t; }
  function showErr(t, where) { var b = where || q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; }
  function hideErr() { q('[data-tw-err]').hidden = true; dropErr.hidden = true; }
  function size(n) { return K.bytes(n); }
  /* Forget what was typed: the boxes are the only place a password ever is. */
  function wipe() {
    [pw, pw2, cur].forEach(function (i) { i.value = ''; i.type = 'password'; });
    [].forEach.call(work.querySelectorAll('[data-tw-show]'), function (b) { b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); });
    strength.textContent = ''; mismatch.textContent = '';
  }
  [].forEach.call(work.querySelectorAll('[data-tw-show]'), function (b) {
    var i = b.parentNode.querySelector('input');
    b.addEventListener('click', function () {
      var show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(show));
    });
  });

  function engine() {
    if (LE.pdfBulk && LE.pdfBulk.protect) return Promise.resolve(LE.pdfBulk);
    return K.load('assets/js/le-pdf.js').then(function () { return K.load('assets/js/le-pdf-bulk.js'); }).then(function () { if (!LE.pdfBulk) throw new Error('engine'); return LE.pdfBulk; });
  }
  var modeSeg = q('[data-tw-mode]');
  modeSeg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !S.busy) setMode(b.getAttribute('data-mode')); });
  function setMode(m) {
    S.mode = m === 'remove' ? 'remove' : 'add';
    [].forEach.call(modeSeg.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === S.mode)); });
    q('[data-tw-add]').hidden = S.mode !== 'add'; q('[data-tw-remove]').hidden = S.mode !== 'remove';
    goBtn.textContent = S.mode === 'add' ? 'Protect PDF' : 'Unlock PDF';
    clear(); hideErr(); refresh();
  }
  function clear() { S.out = null; result.hidden = true; q('[data-tw-gorow]').hidden = false; }
  function refresh() {
    var add = S.mode === 'add';
    if (add) {
      var B = LE.pdfBulk, st = pw.value && B && B.strength ? B.strength(pw.value) : null;
      strength.innerHTML = '';
      if (st) { strength.appendChild(h('<span>Strength: <b></b>. </span>')); strength.querySelector('b').textContent = st.label; strength.appendChild(document.createTextNode((st.hints && st.hints[0]) || (st.score >= 3 ? 'Hard to guess.' : ''))); }
      strength.classList.toggle('is-bad', !!st && st.score < 2);
      mismatch.textContent = pw2.value && pw.value !== pw2.value ? 'The two passwords are different.' : '';
    }
    goBtn.disabled = S.busy || !S.file || (add ? !pw.value || pw.value !== pw2.value : !cur.value);
  }
  [pw, pw2, cur].forEach(function (i) {
    i.addEventListener('input', function () { if (S.out) { clear(); say(''); } refresh(); });
    i.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !goBtn.disabled) { e.preventDefault(); run(); } });
  });

  function openFile(file) {
    if (!file || S.busy) return;
    hideErr();
    if (!/pdf$/i.test(file.type || '') && !/\.pdf$/i.test(file.name || '')) { showErr(['That is not a PDF', 'Choose a file that ends in .pdf.'], dropErr); return; }
    S.file = file; S.locked = false; wipe(); say('');
    q('[data-tw-name]').textContent = file.name || 'document.pdf';
    q('[data-tw-size]').textContent = size(file.size);
    drop.el.hidden = true; work.hidden = false;
    setMode('add');
    try { work.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
    try { pw.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    /* A PDF that is already locked goes straight to "Remove a password". */
    engine().then(function (B) { refresh(); return B.encryptionInfo(file); }).then(function (info) {
      if (file !== S.file || !info || !info.encrypted) return;
      S.locked = true; setMode('remove'); say('This PDF already has a password. Type it to make an unlocked copy.');
      try { cur.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    }).catch(function () { /* run() reports a failed load */ });
  }
  function run() {
    if (!S.file || S.busy) return Promise.resolve();
    var add = S.mode === 'add', file = S.file;
    if (add ? !pw.value || pw.value !== pw2.value : !cur.value) { refresh(); return Promise.resolve(); }
    hideErr(); result.hidden = true; say('');
    S.busy = true; q('[data-tw-gorow]').hidden = true; prog.hidden = false;
    q('[data-tw-stage]').textContent = add ? 'Locking the PDF…' : 'Unlocking the PDF…';
    return engine().then(function (B) {
      return add ? B.protect(file, { userPassword: pw.value, name: file.name }) : B.unlock(file, cur.value, { name: file.name });
    }).then(function (bytes) {
      S.busy = false; prog.hidden = true;
      if (file !== S.file) return;
      S.out = bytes; S.name = K.baseName(file.name) + (add ? '-protected.pdf' : '-unlocked.pdf');
      drawResult(add);
    }, function (e) {
      S.busy = false; prog.hidden = true; q('[data-tw-gorow]').hidden = false; refresh();
      if (e && e.code === 'password' && e.reason === 'incorrect') showErr(['That password did not open it', 'Check Caps Lock and try again. Nothing was saved.']);
      else if (e && e.code === 'password') { showErr(['This PDF already has a password', 'Choose Remove a password and type the current one first.']); }
      else if (e && e.code === 'not-encrypted') showErr(['This PDF has no password', 'There is nothing to remove. Choose Add a password to lock it.']);
      else if (e && /certificate|could not be read|could not be decrypted/.test((e && e.message) || '')) showErr(['This PDF could not be changed', /certificate/.test(e.message) ? 'It is locked in a way that cannot be removed here.' : 'It does not look like a PDF, or it is damaged. Try another file.']);
      else showErr(['It did not work', 'Something went wrong and nothing was saved. Check your connection the first time you use it, then try again.']);
    });
  }
  function drawResult(add) {
    var n = S.out.length;
    result.innerHTML = ''; result.className = 'tw-result';
    var head = h('<p class="tw-big"></p>');
    head.textContent = add ? 'Locked with AES-256.' : 'Unlocked.';
    result.appendChild(head);
    result.appendChild(h(add ? '<p>Opening the copy needs the password. Open it once with the password to check it before you send it.</p>' : '<p>The copy opens without a password.</p>'));
    var row = h('<div class="tw-actions"><button type="button" class="btn btn-gold" data-tw-dl></button></div>'), dl = row.firstChild;
    dl.textContent = 'Download PDF (' + size(n) + ')';
    dl.onclick = function () { K.save(new Blob([S.out], { type: 'application/pdf' }), S.name); say('Saved to Downloads: ' + S.name + ' (' + size(n) + ')'); };
    result.appendChild(row);
    result.hidden = false;
    say(add ? 'Protected. Your original file is not changed.' : 'Unlocked. Your original file is not changed.');
    try { dl.focus({ preventScroll: true }); } catch (e) { /* fine */ }
  }
  goBtn.addEventListener('click', run);
  q('[data-tw-new]').addEventListener('click', function () { if (S.busy) return; S.file = null; wipe(); clear(); work.hidden = true; drop.el.hidden = false; say(''); drop.pick(); });
  /* Leaving the page empties the boxes, so a password is not kept in a page the browser holds for the Back button. */
  window.addEventListener('pagehide', wipe);

  /* The original file goes to the studio's protect job. The password does not: it is typed again there. */
  var studioBtn = q('[data-tw-studio]');
  function studioUrl() {
    var u = new URL(root.getAttribute('data-launch') || '../pdf-studio/?panel=bulk&job=protect', location.href);
    u.searchParams.set('from', 'convert');
    return u.href;
  }
  studioBtn.addEventListener('click', function () {
    if (!S.file || studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var name = S.file.name || 'document.pdf';
    wipe();
    K.handOff(null, { name: name, from: 'pdflock-page', files: [{ blob: S.file, name: name, type: 'application/pdf' }] }).then(function () { location.href = studioUrl(); }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the PDF to the studio. Opening the studio instead; choose the PDF there.');
      setTimeout(function () { location.href = studioUrl().replace(/[?&]from=convert/, ''); }, 1400);
    });
  });

  root.classList.add('is-ready');
  /* A PDF on the page is work: a site update waits rather than reloading it away. */
  K.busy('Password-protect a PDF', function () { return !!S.file; });
  /* For tests and agents. Never reports what was typed. */
  window.LEPdfLockPage = { open: openFile, run: run, setMode: setMode, studioUrl: studioUrl,
    state: function () { return { file: !!S.file, mode: S.mode, locked: S.locked, busy: S.busy, done: !!S.out, bytes: S.out ? S.out.length : 0, name: S.name, ready: !goBtn.disabled }; } };
})();
