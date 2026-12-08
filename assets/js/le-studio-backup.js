/* JustEdit Design Studio: where your work is kept, and backups (loaded on first use, the "backup" module in le-studio-lazy.js).
   The save status ("Saved on this device") opens a popover: your work is kept in this browser on this device, it is not uploaded,
   clearing this browser's data removes it. Actions: Save a backup file (a design pack, .jepack), Open a backup, See what this page has sent.
   Also the commands: saveInfo (the popover) and backupAll (every design in one .zip, via LEPwa.backup; used by Your designs). */
(function () {
  'use strict';
  var P = window.LEStudioPanels;
  if (!P) return;
  var KEY = 'le-saveinfo-seen';
  P._cmds = P._cmds || {};

  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; } }
  function mark() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }

  /* The text in the active language (docs/I18N.md); the English you pass is the fallback and what English readers see. */
  function tt(k, en) { return window.IT && IT.tt ? IT.tt(k, en) : en; }
  function te(k, en) { var v = tt(k, en); return v === en ? en : v.replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  P._cmds.saveInfo = function (c, arg, el) {
    mark();
    var none = !c.S.project;
    var html = '<div class="sx-note-pop"><p>' + te('saveinfo.body', 'Your work is kept in this browser on this device. It is not uploaded. Clearing this browser\'s data removes it.') + '</p>' +
      '<div class="sx-menu">' +
      '<button type="button" data-cmd="exportProject"' + (none ? ' disabled' : '') + '>' + te('btn.saveBackup', 'Save a backup file') + '</button>' +
      '<button type="button" data-cmd="importProject">' + te('btn.openBackup', 'Open a backup') + '</button>' +
      '<button type="button" data-cmd="trustPanel">' + te('saveinfo.seeSent', 'See what this page has sent') + '</button></div></div>';
    c.openPop(el, html, { title: tt('saveinfo.title', 'Where is my work kept?'), cls: 'sx-pop-saveinfo' });
  };

  P._cmds.backupAll = function (c) {
    var pwa = window.LEPwa;
    if (!pwa || !pwa.backup) { c.toast(tt('backup.unavailable', 'Backing up is not available here.')); return; }
    c.toast(tt('backup.packing', 'Packing every design…'));
    pwa.backup().then(function (x) {
      if (!x || (!x.designs && !x.recipes)) { c.toast(tt('backup.none', 'Nothing to back up yet.')); return; }
      c.download(x.blob, 'justedit-backup-' + new Date().toISOString().slice(0, 10) + '.zip');
    }).catch(function (err) { c.toast((err && err.message) || tt('backup.failed', 'The backup could not be made.')); });
  };

  window.LEStudioBackup = { firstTime: seen, markSeen: mark };
})();
